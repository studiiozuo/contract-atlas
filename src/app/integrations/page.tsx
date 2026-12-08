import { db } from "@/lib/db";
import type { AgentRun } from "@/lib/types";
import { getSettings, integrationStatus, monthSpend } from "@/lib/services";
import { rateLimitConfig } from "@/lib/ratelimit";
import { MODEL } from "@/lib/ai/claude";
import { agentById } from "@/lib/agents/registry";
import { Badge, Card, PageHeader, Stat } from "@/components/ui";
import { TestButton } from "@/components/test-button";
import { money } from "@/lib/format";

export const dynamic = "force-dynamic";

const SOURCES = [
  { key: "anthropic", name: "Anthropic Claude API", env: "ANTHROPIC_API_KEY", purpose: "Structured extraction, eligibility review, drafting, web research (web search tool).", test: "anthropic" },
  { key: "samGov", name: "SAM.gov Get Opportunities API", env: "SAM_GOV_API_KEY", purpose: "Currently open federal & defense solicitations (the only source treated as 'verified open').", test: "sam" },
  { key: "usaspending", name: "USAspending.gov API", env: "(no key)", purpose: "Historical awards & spending trends only — never proof a solicitation is open.", test: "usaspending" },
  { key: "database", name: "Database", env: "SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY", purpose: "Supabase Postgres (JSONB + pgvector). Falls back to a local JSON file when not configured.", test: "database" },
  { key: "voyage", name: "Voyage AI embeddings (optional)", env: "VOYAGE_API_KEY", purpose: "Semantic retrieval over uploaded solicitation documents (pgvector).", test: "voyage" },
  { key: "cronSecret", name: "Scheduler secret", env: "CRON_SECRET", purpose: "Authenticates Vercel Cron / the local worker calling /api/cron/tick." },
] as const;

export default async function Integrations() {
  const st = integrationStatus();
  const [settings, spend, runs] = await Promise.all([getSettings(), monthSpend(), db.list<AgentRun>("agent_runs")]);
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const monthRuns = runs.filter((r) => new Date(r.startedAt) >= start);
  const byAgent = new Map<string, { runs: number; cost: number; failed: number }>();
  for (const r of monthRuns) {
    const a = byAgent.get(r.agentId) ?? { runs: 0, cost: 0, failed: 0 };
    a.runs++; a.cost += r.costUsd; if (r.status === "failed") a.failed++;
    byAgent.set(r.agentId, a);
  }
  const value = (k: string) => (st as Record<string, unknown>)[k];
  return (
    <div className="space-y-3">
      <PageHeader title="Integrations & MCP" sub="Connection status, live tests, rate limits and AI cost. Keys live only in environment variables — never in the database or the browser." />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="AI spend this month" value={money(spend)} sub={`budget ${money(settings.aiMonthlyBudgetUsd)}`} tone={spend > settings.aiMonthlyBudgetUsd ? "neg" : undefined} />
        <Stat label="Agent runs this month" value={monthRuns.length} />
        <Stat label="Failed runs" value={monthRuns.filter((r) => r.status === "failed").length} tone={monthRuns.some((r) => r.status === "failed") ? "warn" : undefined} />
        <Stat label="Model" value={<span className="text-sm">{MODEL}</span>} sub="ANTHROPIC_MODEL to override" />
      </div>
      <Card title="Runtime data sources" dense>
        <table className="w-full text-xs">
          <thead className="text-left text-[10.5px] uppercase text-muted"><tr><th className="px-3 py-1.5">Service</th><th>Status</th><th>Env</th><th>Purpose</th><th className="px-3">Test</th></tr></thead>
          <tbody>
            {SOURCES.map((s) => {
              const v = value(s.key);
              const on = s.key === "database" ? true : Boolean(v);
              return (
                <tr key={s.key} className="border-t border-line/60 align-top">
                  <td className="px-3 py-2 font-medium">{s.name}</td>
                  <td className="py-2">{s.key === "database" ? <Badge tone={v === "supabase" ? "pos" : "warn"}>{String(v)}</Badge> : <Badge tone={on ? "pos" : "neutral"}>{on ? "configured" : "not configured"}</Badge>}</td>
                  <td className="py-2 font-mono text-[10.5px] text-muted">{s.env}</td>
                  <td className="py-2 pr-2 text-muted">{s.purpose}</td>
                  <td className="px-3 py-2">{"test" in s ? <TestButton service={s.test} /> : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Rate limits (per process, requests/min)">
          <ul className="text-xs">
            {rateLimitConfig().map((r) => <li key={r.host} className="flex justify-between border-b border-line/60 py-1"><span className="font-mono">{r.host}</span><span>{r.perMinute}/min</span></li>)}
          </ul>
          <p className="mt-2 text-[11px] text-muted">Override with <code>RATE_LIMIT_SAM_GOV=10</code> etc. SAM.gov enforces daily quotas per key tier; keep scans to the agent schedules.</p>
        </Card>
        <Card title="AI cost by agent (this month)">
          {byAgent.size ? (
            <ul className="text-xs">
              {[...byAgent.entries()].sort((a, b) => b[1].cost - a[1].cost).map(([id, a]) => <li key={id} className="flex justify-between border-b border-line/60 py-1"><span>{agentById(id)?.name ?? id}</span><span className="text-muted">{a.runs} runs{a.failed ? ` · ${a.failed} failed` : ""} · <b className="text-fg">{money(a.cost)}</b></span></li>)}
            </ul>
          ) : <p className="text-xs text-muted">No agent runs this month.</p>}
        </Card>
      </div>
      <Card title="MCP: development tooling vs. production runtime">
        <div className="grid gap-3 text-xs md:grid-cols-2">
          <div>
            <div className="mb-1 font-semibold">Development (Claude Code) — <code>.mcp.json</code></div>
            <p className="text-muted">MCP servers in <code>.mcp.json</code> help you build and maintain this codebase from Claude Code: GitHub (issues/PRs), Supabase (schema & migrations), Playwright (UI checks), Context7 (library docs), filesystem. They are <b>not</b> used by the running app and never see production data unless you point them at it.</p>
          </div>
          <div>
            <div className="mb-1 font-semibold">Production runtime</div>
            <p className="text-muted">The deployed app talks to data sources through typed server-side adapters (<code>src/lib/sources/*</code>) with rate limits, and to Claude through the Anthropic SDK. Agents run on the server via the job queue; secrets are read from environment variables only. Restricted/controlled material is screened out before any AI call.</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
