import { computeScore, prisma, type ScoreSignals } from "@sp/db";
import { callTool, defaultCtx } from "@sp/mcp-prospect";
import { copywriter, researcher, scorer, scout } from "./agents.js";
import { Budget } from "./budget.js";
import { runCostCap } from "./config.js";
import { pool } from "./pool.js";
import { AgentError, runAgent, type AgentSpec, type QueryFn } from "./runner.js";

export interface PipelineOptions {
  icp?: string;
  location?: string;
  /** New leads to find. Ignored in continue mode. */
  limit?: number;
  /** Skip the Scout and push existing leads further down the pipeline. */
  continueOnly?: boolean;
  /** Only these companies (continue mode). */
  companyIds?: string[];
  concurrency?: number;
  retries?: number;
  costCapUsd?: number;
  model?: string;
  queryFn?: QueryFn;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
  signal?: AbortSignal;
}

export interface PipelineSummary {
  runId: string;
  found: number;
  researched: number;
  qualified: number;
  disqualified: number;
  drafted: number;
  failed: { companyId: string; stage: string; error: string }[];
  skippedForBudget: number;
  costUsd: number;
  capUsd: number;
  status: "succeeded" | "failed" | "cancelled";
}

type Stage = "research" | "score" | "copy";
class BudgetExhausted extends Error {}

/** Scout → Researcher → Scorer → Copywriter, in batches, with retries and a run-wide cost cap. */
export async function runPipeline(o: PipelineOptions): Promise<PipelineSummary> {
  const log = o.log ?? (() => {});
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const retries = o.retries ?? 2;
  const budget = new Budget(o.costCapUsd ?? runCostCap());
  const settings = await prisma.settings.findUnique({ where: { id: "default" } });
  if (!settings) throw new Error("Settings row missing; run `pnpm db:seed` first.");

  const run = await prisma.agentRun.create({
    data: {
      agent: "orchestrator", status: "running",
      input: {
        icp: o.icp ?? null, location: o.location ?? null, limit: o.limit ?? null, continueOnly: !!o.continueOnly,
        companyIds: o.companyIds ?? null, concurrency: o.concurrency ?? 3, retries, costCapUsd: budget.capUsd, model: o.model ?? null,
      },
    },
  });
  const summary: PipelineSummary = {
    runId: run.id, found: 0, researched: 0, qualified: 0, disqualified: 0, drafted: 0,
    failed: [], skippedForBudget: 0, costUsd: 0, capUsd: budget.capUsd, status: "succeeded",
  };

  /** Run one agent with a budget reservation and retries (exponential backoff). */
  async function attempt<T>(spec: AgentSpec<any>, prompt: string, input: unknown, companyId?: string): Promise<{ runId: string; output: T }> {
    let lastErr: unknown;
    for (let i = 0; i <= retries; i++) {
      if (o.signal?.aborted) throw new Error("cancelled");
      // Start an agent only if a useful share of its usual budget is left.
      const slot = budget.reserve(spec.maxUsd, spec.maxUsd * 0.25);
      if (!slot) throw new BudgetExhausted(`cost cap of $${budget.capUsd.toFixed(2)} reached`);
      try {
        const r = await runAgent(spec, prompt, {
          parentRunId: run.id, companyId, input, budgetUsd: slot.amount, queryFn: o.queryFn, model: o.model, signal: o.signal,
        });
        slot.settle(r.costUsd);
        return r as { runId: string; output: T };
      } catch (e) {
        slot.settle(e instanceof AgentError ? e.costUsd : 0);
        lastErr = e;
        if (e instanceof AgentError && !e.retriable) break;
        if (i < retries) {
          log(`  ${spec.name} failed (${(e as Error).message}); retrying in ${2 ** i * 2}s`);
          await sleep(2 ** i * 2000);
        }
      }
    }
    throw lastErr;
  }

  // ---- Scout
  let companyIds: string[] = o.companyIds ?? [];
  try {
    if (!o.continueOnly) {
      if (!o.icp || !o.location) throw new Error("--icp and --location are required");
      const limit = Math.max(1, Math.min(o.limit ?? 25, 100));
      log(`Scout: finding up to ${limit} leads for "${o.icp}" in ${o.location}`);
      const { output } = await attempt<{ companyIds: string[] }>(
        scout,
        `ICP: ${o.icp}\nLocation: ${o.location}\nFind up to ${limit} new leads.\n\nStudio settings:\n${JSON.stringify({ icp: settings.icp, offer: settings.offer })}`,
        { icp: o.icp, location: o.location, limit },
      );
      // Trust the database, not the model's list: keep only real, new companies.
      const real = await prisma.company.findMany({ where: { id: { in: output.companyIds }, status: "new" }, select: { id: true } });
      companyIds = real.map((c) => c.id).slice(0, limit);
      summary.found = companyIds.length;
      log(`Scout: ${companyIds.length} new lead(s)`);
    } else if (!companyIds.length) {
      const open = await prisma.company.findMany({
        where: { status: { in: ["new", "researched", "qualified"] } },
        orderBy: { createdAt: "asc" }, select: { id: true },
      });
      companyIds = open.map((c) => c.id);
      log(`Continuing ${companyIds.length} open lead(s)`);
    }
  } catch (e) {
    summary.status = e instanceof BudgetExhausted ? "cancelled" : "failed";
    summary.failed.push({ companyId: "-", stage: "scout", error: (e as Error).message });
    return finishRun(summary, budget, run.id);
  }

  // ---- Per-lead chain: research → score → copy, `concurrency` leads at a time
  async function processLead(companyId: string) {
    let stage: Stage = "research";
    try {
      let c = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, include: { research: true, score: true, contacts: true, messages: true } });

      if (c.status === "new" || !c.research) {
        stage = "research";
        log(`Research: ${c.name}`);
        await attempt(researcher, `Research this lead (id ${c.id}): ${c.name}, ${c.website ?? c.domain}`, { companyId }, companyId);
        c = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, include: { research: true, score: true, contacts: true, messages: true } });
        if (!c.research) throw new Error("Researcher finished without saving research");
        summary.researched++;
      }

      if (!c.score || c.status === "researched") {
        stage = "score";
        log(`Score: ${c.name}`);
        const r = await attempt<ScoreSignals>(scorer, `Assess this lead (id ${c.id}): ${c.name}`, { companyId }, companyId);
        const contact = await prisma.contact.findFirst({ where: { companyId, email: { not: null } }, orderBy: { emailConfidence: "desc" } });
        const { total, breakdown } = computeScore(r.output, contact);
        const saved = await callTool({ ...defaultCtx(), parentRunId: r.runId }, "save_score", { companyId, total, breakdown, reasoning: r.output.summary });
        if (!saved.ok) throw new Error(`save_score: ${saved.error}`);
        c = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, include: { research: true, score: true, contacts: true, messages: true } });
        log(`  ${c.name}: ${total}/100 → ${c.status}`);
      }
      if (c.status === "qualified") summary.qualified++;
      if (c.status === "disqualified") { summary.disqualified++; return; }

      const hasEmail = c.contacts.some((p) => p.email);
      const target = c.status === "qualified" ? await draftTarget(c) : null;
      if (target) {
        stage = "copy";
        log(`Copy: ${c.name} → ${target.email}`);
        await attempt(copywriter, `Write the three outreach drafts for this lead (id ${c.id}): ${c.name}, for contact ${target.id} <${target.email}>`, { companyId }, companyId);
        const n = await prisma.message.count({ where: { companyId, contactId: target.id, status: "draft" } });
        if (n < 3) throw new Error(`Copywriter saved ${n} of 3 drafts`);
        summary.drafted++;
      } else if (c.status === "qualified" && !hasEmail) {
        log(`  ${c.name}: qualified but no contact email found; add one by hand to draft outreach`);
      }
    } catch (e) {
      if (e instanceof BudgetExhausted) { summary.skippedForBudget++; return; }
      summary.failed.push({ companyId, stage, error: (e as Error).message });
      log(`  failed at ${stage}: ${(e as Error).message}`);
    }
  }

  await pool(companyIds, o.concurrency ?? 3, processLead);
  if (o.signal?.aborted) summary.status = "cancelled";
  return finishRun(summary, budget, run.id);
}

type LeadRow = { id: string; domain: string | null; contacts: { id: string; email: string | null; emailConfidence: number | null }[]; messages: { contactId: string | null; status: string }[] };

/**
 * The contact to draft for, or null when nothing needs drafting. A contact is usable if it
 * has an email, isn't suppressed and never bounced. Drafts are written once per contact, so
 * a lead whose first address bounced gets fresh drafts once a new contact is added.
 */
export async function draftTarget(c: LeadRow) {
  const sup = await prisma.suppression.findMany({ select: { value: true } });
  const blocked = new Set(sup.map((s) => s.value.toLowerCase()));
  if (c.domain && blocked.has(c.domain.toLowerCase())) return null;
  const usable = c.contacts
    .filter((p): p is typeof p & { email: string } => !!p.email)
    .filter((p) => !blocked.has(p.email.toLowerCase()) && !blocked.has(p.email.split("@")[1]!.toLowerCase()))
    .filter((p) => !c.messages.some((m) => m.contactId === p.id && m.status === "bounced"))
    .sort((a, b) => (b.emailConfidence ?? 0) - (a.emailConfidence ?? 0));
  // A usable contact that already has messages keeps the lead (no second thread); top it up
  // only if a draft is missing. Rejected drafts count: you turned those down on purpose.
  const started = usable.find((p) => c.messages.some((m) => m.contactId === p.id));
  if (started) return c.messages.filter((m) => m.contactId === started.id).length < 3 ? started : null;
  return usable[0] ?? null;
}

async function finishRun(summary: PipelineSummary, budget: Budget, runId: string) {
  // The run's own cost is what its agents spent; child runs carry the token detail.
  const children = await prisma.agentRun.aggregate({
    where: { parentId: runId }, _sum: { inputTokens: true, outputTokens: true, costUsd: true },
  });
  summary.costUsd = Number((children._sum.costUsd ?? budget.spentUsd).toFixed(4));
  const { runId: _r, ...output } = summary;
  await prisma.agentRun.update({
    where: { id: runId },
    data: {
      status: summary.status, output, costUsd: summary.costUsd,
      inputTokens: children._sum.inputTokens ?? 0, outputTokens: children._sum.outputTokens ?? 0,
      error: summary.status === "succeeded" ? (summary.failed.length ? `${summary.failed.length} lead(s) failed` : null) : summary.failed[0]?.error ?? summary.status,
      finishedAt: new Date(),
    },
  });
  return summary;
}

/** Re-run a past run: an orchestrator run re-runs with the same input; an agent run re-runs that lead from its stage. */
export async function rerun(agentRunId: string, o: Omit<PipelineOptions, "icp" | "location" | "limit" | "continueOnly" | "companyIds"> = {}) {
  const past = await prisma.agentRun.findUnique({ where: { id: agentRunId } });
  if (!past) throw new Error(`No agent run ${agentRunId}`);
  if (past.agent === "orchestrator" || past.agent === "scout") {
    const i = (past.agent === "orchestrator" ? past.input : (await prisma.agentRun.findUnique({ where: { id: past.parentId ?? "" } }))?.input ?? past.input) as Record<string, any>;
    return runPipeline({ ...o, icp: i.icp, location: i.location, limit: i.limit, continueOnly: i.continueOnly, companyIds: i.companyIds ?? undefined });
  }
  if (!past.companyId) throw new Error(`Run ${agentRunId} (${past.agent}) has no lead to re-run`);
  const lead = await prisma.company.findUniqueOrThrow({ where: { id: past.companyId } });
  if (["contacted", "replied", "won", "lost"].includes(lead.status)) {
    throw new Error(`${lead.name} is already ${lead.status}; re-running ${past.agent} would undo that`);
  }
  // Reset the lead to the stage before this agent, then continue from there.
  if (past.agent === "researcher") await prisma.company.update({ where: { id: past.companyId }, data: { status: "new" } });
  if (past.agent === "scorer") await prisma.company.update({ where: { id: past.companyId }, data: { status: "researched", statusReason: null } });
  if (past.agent === "copywriter") await prisma.message.deleteMany({ where: { companyId: past.companyId, status: { in: ["draft", "rejected"] } } });
  return runPipeline({ ...o, continueOnly: true, companyIds: [past.companyId] });
}
