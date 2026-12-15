import { parseArgs } from "node:util";
import { prisma } from "@sp/db";
import { DEFAULT_MODEL, runCostCap } from "./config.js";
import { rerun, runPipeline, type PipelineSummary } from "./orchestrator.js";

const HELP = `Usage:
  pnpm agents run --icp "<who>" --location "<where>" [--limit 25]
  pnpm agents continue [--id <companyId> ...]     push existing leads through research, scoring and drafting
  pnpm agents rerun <agentRunId>                   re-run a past run (orchestrator: same input; agent: that lead from that stage)

Options:
  --limit <n>         new leads to find (default 25, max 100)
  --concurrency <n>   leads processed at once (default 3)
  --retries <n>       retries per agent call (default 2)
  --cap <usd>         cost cap for this run (default RUN_COST_CAP_USD or $2)
  --model <id>        Claude model (default ${DEFAULT_MODEL})

Drafts are saved for approval in the dashboard. Nothing is sent from here.`;

function positive(v: string | undefined, name: string): number | undefined {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`--${name} must be a positive number`);
  return n;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      icp: { type: "string" },
      location: { type: "string" },
      limit: { type: "string" },
      id: { type: "string", multiple: true },
      concurrency: { type: "string" },
      retries: { type: "string" },
      cap: { type: "string" },
      model: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [cmd, arg] = positionals;
  if (values.help || !cmd) {
    console.log(HELP);
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.warn("Note: ANTHROPIC_API_KEY is not set in .env; the agents will use whatever credential Claude Code finds.");
  }

  const controller = new AbortController();
  process.on("SIGINT", () => {
    console.log("\nStopping after the current calls...");
    controller.abort();
  });

  const common = {
    concurrency: positive(values.concurrency, "concurrency"),
    retries: values.retries === undefined ? undefined : Math.max(0, Math.floor(Number(values.retries))),
    costCapUsd: positive(values.cap, "cap") ?? runCostCap(),
    model: values.model,
    signal: controller.signal,
    log: (line: string) => console.log(line),
  };
  console.log(`Model ${common.model ?? DEFAULT_MODEL}, cost cap $${common.costCapUsd.toFixed(2)}`);

  let s: PipelineSummary;
  if (cmd === "run") {
    if (!values.icp || !values.location) throw new Error("run needs --icp and --location");
    s = await runPipeline({ ...common, icp: values.icp, location: values.location, limit: positive(values.limit, "limit") });
  } else if (cmd === "continue") {
    s = await runPipeline({ ...common, continueOnly: true, companyIds: values.id });
  } else if (cmd === "rerun") {
    if (!arg) throw new Error("rerun needs an agent run id");
    s = await rerun(arg, common);
  } else {
    console.log(HELP);
    process.exitCode = 1;
    return;
  }

  console.log(`\nRun ${s.runId}: ${s.status}`);
  console.log(`  found ${s.found} · researched ${s.researched} · qualified ${s.qualified} · disqualified ${s.disqualified} · drafted ${s.drafted}`);
  const capNote = s.skippedForBudget ? ` · ${s.skippedForBudget} lead(s) skipped at the cap` : "";
  console.log(`  cost $${s.costUsd.toFixed(2)} of $${s.capUsd.toFixed(2)} cap${capNote}`);
  for (const f of s.failed) console.log(`  failed: ${f.companyId} at ${f.stage}: ${f.error}`);
  if (s.drafted) console.log("  Review the drafts in the dashboard's approval queue.");
  if (s.status === "failed") process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
