// Regenerates agents/*.md from the runtime registry (src/lib/agents/registry.ts), so the written agent
// definitions can never drift from what the orchestrator actually runs.   npx tsx scripts/gen-agent-docs.ts
import { writeFileSync, mkdirSync } from "node:fs";
import { AGENTS } from "../src/lib/agents/registry";

mkdirSync("agents", { recursive: true });
const shift = { morning: "Morning operations", afternoon: "Afternoon operations", all_day: "All-day operations", evening: "Evening operations", on_demand: "On demand" } as const;
const money = (n: number) => "$" + n;
const index: string[] = [
  "# Agent workforce",
  "",
  "Generated from `src/lib/agents/registry.ts` by `scripts/gen-agent-docs.ts`. All agents run server-side through one persistent task queue (`agent_tasks`) driven by the scheduler (`/api/cron/tick`, `npm run worker`) and by events; none depends on a Claude Code session.",
  "",
  "| # | Agent | Shift | Schedule (UTC) | Daily AI budget | Uses AI |",
  "|---|---|---|---|---|---|",
];
for (const a of AGENTS) {
  const file = `${a.number}-${a.id.replace(/_/g, "-")}.md`;
  index.push(`| ${a.number} | [${a.name}](./${file}) | ${shift[a.shift]} | \`${a.defaultSchedule || "events / on demand"}\` | ${money(a.defaultDailyBudgetUsd)} | ${a.usesAi} |`);
  writeFileSync(
    `agents/${file}`,
    [
      `# ${a.number} · ${a.name}`,
      "",
      a.role,
      "",
      "## Responsibilities",
      ...a.responsibilities.map((r) => `- ${r}`),
      "",
      "## Task kinds",
      ...a.tasks.map((t) => `- \`${t.kind}\` — ${t.label}${t.scheduled ? " (scheduled)" : ""}`),
      "",
      "## Operation",
      `- Shift: ${shift[a.shift]}; default schedule \`${a.defaultSchedule || "none — runs on events or when assigned"}\` (UTC, editable in Agent Control Center → Configure).`,
      `- Default daily AI budget: ${money(a.defaultDailyBudgetUsd)}. When exhausted, paid AI calls stop and deterministic engines are used where possible.`,
      `- AI usage: ${a.usesAi}. Every paid call is recorded in \`expenses\` and charged to this agent.`,
      "- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.",
      "- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.",
      "",
    ].join("\n"),
  );
}
writeFileSync("agents/README.md", index.join("\n") + "\n");
console.log(`Wrote ${AGENTS.length} agent definitions.`);
