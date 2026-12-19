import { ActionButton } from "@/components/pw/act";
import { FeesForm, LivePanel, PortfolioEditor, ScopesEditor, SettingsNumbers } from "@/components/pw/c-forms";
import { Bar, Kpi, PageTitle, Panel, Tag, ago, cx, usd } from "@/components/pw/ui";
import { dailyCap, dayKey } from "@/lib/pw/policy";
import { getSettings } from "@/lib/pw/ops";
import { currentStore } from "@/lib/pw/ops";
import { storeFor } from "@/lib/pw/store";
import { loadWorkspace } from "@/lib/pw/views";
import type { Approval, OperatingMode } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const MODES: { id: OperatingMode; name: string; text: string }[] = [
  { id: "observation", name: "Observation", text: "Agents monitor authorized opportunities, research and recommend. No production work and no external actions are executed." },
  { id: "supervised", name: "Supervised (default)", text: "Agents execute permitted internal work automatically. Every external action — proposals, messages, contracts, deliveries, purchases — waits for your approval." },
  { id: "authorized", name: "Authorized automation", text: "Agents may run explicitly enabled scopes on integrations that officially support them, within financial limits. Everything else still requires approval. Purchases, permission changes, agent activation and contract acceptance always require approval." },
];

export default async function SettingsPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const s = w.settings;
  const live = await getSettings(storeFor("live"));
  const liveApprovals = await storeFor("live").list<Approval>("approvals");
  const pendingLive = liveApprovals.find((a) => a.kind === "enable_live" && a.status === "pending");
  const today = dayKey();
  const spentToday = Math.round(w.apiUsage.filter((u) => !u.simulated && u.at.startsWith(today)).reduce((a, u) => a + u.costUsd, 0) * 100) / 100;
  const cap = dailyCap(s, today);
  const audit = [...w.audit].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80);
  const jobs = w.jobs;

  return (
    <div className="space-y-4">
      <PageTitle kicker="System Settings" title="Controls & limits" sub={`Settings for the ${w.env === "demo" ? "demonstration" : "live"} environment. Demo and live settings are stored separately.`} />

      <Panel title="Operating mode">
        <div className="grid gap-3 md:grid-cols-3">
          {MODES.map((m) => (
            <div key={m.id} className={cx("rounded-xl border p-3", s.mode === m.id ? "border-pw-violet bg-pw-violet/10" : "border-pw-line")}>
              <div className="flex items-center justify-between gap-2"><span className="font-display text-[14px] font-semibold">{m.name}</span>{s.mode === m.id && <Tag tone="violet">Active</Tag>}</div>
              <p className="mt-1 text-[12px] text-pw-muted">{m.text}</p>
              {s.mode !== m.id && <div className="mt-2"><ActionButton action="set_mode" input={{ mode: m.id }} confirm={m.id === "authorized" ? "Authorized automation only applies to scopes you enable on integrations that support them. Continue?" : undefined}>Switch to {m.name.split(" ")[0]}</ActionButton></div>}
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Spending & capacity limits">
          <div className="mb-3 grid grid-cols-2 gap-2.5">
            <Kpi label="API spend today" value={usd(spentToday)} tone={spentToday > cap * 0.8 ? "amber" : "fg"} sub={`Cap ${usd(cap)}${cap !== s.dailyApiCapUsd ? ` (incl. approved +${usd(cap - s.dailyApiCapUsd)})` : ""}`} />
            <Kpi label="Daily cap (base)" value={usd(s.dailyApiCapUsd)} sub="Above it, tasks pause for approval" />
          </div>
          <Bar value={cap ? spentToday / cap : 0} tone={spentToday > cap * 0.8 ? "amber" : "emerald"} className="mb-4" />
          <SettingsNumbers fields={[
            { key: "dailyApiCapUsd", label: "Daily API cap (USD)", value: s.dailyApiCapUsd, min: 0, max: 100, step: 0.5, hint: "Default $5. Hard maximum $100." },
            { key: "revenueTargetDaily", label: "Daily revenue target (USD)", value: s.revenueTargetDaily, min: 0, max: 1_000_000 },
            { key: "humanReviewCapacityPerWeek", label: "Human review capacity (projects / week)", value: s.humanReviewCapacityPerWeek, min: 0, max: 1000 },
            { key: "maxRevisions", label: "Max QA revisions per task", value: s.maxRevisions, min: 0, max: 5 },
          ]} />
        </Panel>
        <Panel title="Fee assumptions">
          <p className="mb-3 text-[12px] text-pw-amber">Assumptions for estimates and default fee splits — verify against each marketplace&apos;s current terms before relying on them. Recorded payments can override fees per transaction.</p>
          <FeesForm fees={s.fees} />
        </Panel>
      </div>

      <Panel title="Credentials & portfolio (used by proposals)">
        <p className="mb-3 text-[12px] text-pw-muted">Proposal agents may cite only what you enter here. Missing information is marked [NEEDS INPUT] — agents never invent qualifications, clients, testimonials or portfolio projects.</p>
        <PortfolioEditor portfolio={s.portfolio} qualifications={s.qualifications} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Authorized automation scopes">
          <p className="mb-2 text-[12px] text-pw-muted">One per line, as <code className="text-pw-cyan">marketplace:action</code> (e.g. <code className="text-pw-cyan">pixelspun:send_client_message</code>). Scopes apply only in Authorized mode and only where an integration officially supports the action; currently no marketplace integration supports automated submission.</p>
          <ScopesEditor scopes={s.automationScopes} />
        </Panel>
        <Panel title="Pause controls">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <ActionButton action="global_pause" input={{ paused: !s.globalPause }} variant={s.globalPause ? "success" : "danger"} confirm={s.globalPause ? undefined : "Pause the entire workforce?"}>{s.globalPause ? "Resume workforce" : "Emergency stop — pause all"}</ActionButton>
            {s.globalPause && <Tag tone="red">Global pause active</Tag>}
          </div>
          <ul className="divide-y divide-pw-line">
            {w.departments.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 py-1.5 text-[12.5px]">
                <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.name}{d.paused && <Tag tone="amber">Paused</Tag>}</span>
                <ActionButton action="pause_department" input={{ id: d.id, paused: !d.paused }} className="px-2 py-1 text-[11.5px]">{d.paused ? "Resume" : "Pause"}</ActionButton>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11.5px] text-pw-muted">Individual agents are paused from Agent Workforce.</p>
        </Panel>
      </div>

      <Panel title="Queue" id="queue">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Kpi label="Queued" value={jobs.filter((j) => j.status === "queued").length} tone="cyan" />
          <Kpi label="Leased" value={jobs.filter((j) => j.status === "leased").length} tone="violet" />
          <Kpi label="Succeeded" value={jobs.filter((j) => j.status === "succeeded").length} tone="emerald" />
          <Kpi label="Dead-lettered" value={jobs.filter((j) => j.status === "dead").length} tone={jobs.some((j) => j.status === "dead") ? "red" : "fg"} />
        </div>
        <div className="mt-3 flex items-center gap-2"><ActionButton action="run_queue" input={{ max: 10 }}>Run queue now</ActionButton><span className="text-[12px] text-pw-muted">Dispatch: {process.env.REDIS_URL ? "Redis + BullMQ" : "database polling (no REDIS_URL)"}</span></div>
      </Panel>

      <Panel title="Enable live workforce" id="live" className="border-pw-emerald/40">
        <p className="mb-3 text-[12.5px] text-pw-muted">Live operation runs real Grok calls on real client work. Before it can be enabled, every check must pass: tested xAI credentials, durable database, access control, credential encryption key, a spending limit, Supervised mode, documented marketplace integrations and an approved operator request. Live data is isolated from the demonstration environment.</p>
        <div className="mb-3 flex flex-wrap gap-2 text-[12px]">
          <Tag tone={live.liveEnabled ? "emerald" : "muted"}>{live.liveEnabled ? `Live enabled ${live.liveEnabledAt ? ago(live.liveEnabledAt) : ""}` : "Live not enabled"}</Tag>
          {pendingLive && <Tag tone="amber">Operator approval pending</Tag>}
          {liveApprovals.some((a) => a.kind === "enable_live" && a.status === "approved") && <Tag tone="emerald">Operator approved</Tag>}
        </div>
        <LivePanel liveEnabled={live.liveEnabled} env={w.env} pendingLiveApprovalId={pendingLive?.id} />
      </Panel>

      <Panel title={`Audit log (${w.audit.length})`} pad={false}>
        <div className="max-h-[480px] overflow-y-auto" tabIndex={0} role="region" aria-label="Audit log">
          <ul className="divide-y divide-pw-line">
            {audit.map((a) => (
              <li key={a.id} className="grid gap-1 px-4 py-1.5 text-[12px] sm:grid-cols-[140px_110px_200px_1fr]">
                <span className="text-pw-muted">{new Date(a.at).toLocaleString()}</span>
                <span className="font-mono text-pw-violet-hi">{a.actor}</span>
                <span className="font-medium">{a.action}</span>
                <span className="truncate text-pw-muted">{a.entity}{a.entityId ? ` ${a.entityId}` : ""}{a.detail ? ` — ${a.detail}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      </Panel>
    </div>
  );
}
