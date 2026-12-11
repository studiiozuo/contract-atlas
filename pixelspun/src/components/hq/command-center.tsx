"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { OctagonAlert, Pause, Play, RefreshCw, ShieldCheck, Zap } from "lucide-react";
import { api, errText } from "../api";
import { CashFlowChart, FlowTable, NetLineChart, type FlowRow } from "../charts";
import { Badge, Button, Card, CardHeader, cn, Field, Input, Label, PageHeader, Select, Stat } from "../ui";
import { num, pct, usd } from "@/lib/format";
import { Ago } from "../agents/time";

type Data = Awaited<ReturnType<typeof import("@/lib/metrics").commandCenter>>;
interface Ev { id: string; agent_key: string | null; event_type: string; level: "info" | "success" | "warn" | "error"; message: string; created_at: string }
const RANGES = [{ v: "7d", l: "7 days" }, { v: "30d", l: "30 days" }, { v: "90d", l: "90 days" }, { v: "365d", l: "1 year" }, { v: "all", l: "Lifetime" }, { v: "custom", l: "Custom…" }];

export function CommandCenter({ initial, initialSeries, initialEvents, role }: { initial: Data; initialSeries: FlowRow[]; initialEvents: Ev[]; role: string }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [events, setEvents] = useState(initialEvents);
  const [series, setSeries] = useState(initialSeries);
  const [bucket, setBucket] = useState<"day" | "week" | "month">("day");
  const [range, setRange] = useState("30d");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [budget, setBudget] = useState(String(initial.limits.daily_spend_limit_usd));
  const [conc, setConc] = useState(String(initial.limits.concurrent_jobs));
  const lastEvent = useRef(initialEvents[0]?.created_at ?? new Date(0).toISOString());

  const refresh = useCallback(async () => {
    const [dash, ev] = await Promise.all([
      api<Data>("/api/dashboard").catch(() => null),
      api<{ events: Ev[] }>(`/api/events?since=${encodeURIComponent(lastEvent.current)}&limit=50`).catch(() => null),
    ]);
    if (dash) setD(dash);
    if (ev?.events.length) {
      lastEvent.current = ev.events[0].created_at;
      setEvents((old) => [...ev.events, ...old].slice(0, 120));
    }
  }, []);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 5000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    if (range === "custom" && (!custom.from || !custom.to)) return;
    const q = range === "custom" ? `from=${custom.from}&to=${custom.to}` : range === "all" ? "" : `range=${range}`;
    api<{ series: FlowRow[] }>(`/api/revenue/series?bucket=${bucket}&${q}`).then((r) => setSeries(r.series)).catch(() => {});
  }, [bucket, range, custom]);

  async function act(label: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
      setMsg({ tone: "ok", text: ok });
      await refresh();
      router.refresh();
    } catch (e) {
      setMsg({ tone: "err", text: errText(e) });
    } finally {
      setBusy(null);
    }
  }
  const control = (action: string, ok: string) => act(action, () => api("/api/workforce/control", { method: "POST", json: { action } }), ok);
  const s = d.settings;
  const isAdmin = role === "admin" || role === "owner";

  return (
    <div>
      <PageHeader n="01" title="Command Center" sub="Live state of the workforce. Revenue counts received payouts only — estimates and approvals are shown separately." />

      {/* controls */}
      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {s.workforce_state === "paused" ? (
            <Button variant="primary" disabled={!!busy || s.emergency_stop} onClick={() => control("start", "Workforce started")}><Play size={15} /> START WORKFORCE</Button>
          ) : (
            <Button variant="warn" disabled={!!busy} onClick={() => control("pause", "Workforce paused")}><Pause size={15} /> PAUSE WORKFORCE</Button>
          )}
          <Link href="/approvals"><Button><ShieldCheck size={15} /> APPROVAL QUEUE {d.pending_approvals > 0 && <span className="num rounded bg-warn/20 px-1.5 text-warn">{d.pending_approvals}</span>}</Button></Link>
          {s.emergency_stop ? (
            <Button variant="secondary" disabled={!!busy || !isAdmin} title={isAdmin ? "" : "Admin or owner required"} onClick={() => control("clear_emergency_stop", "Emergency stop cleared — press START to resume")}>Clear emergency stop</Button>
          ) : (
            <Button variant="danger" disabled={!!busy} onClick={() => confirm("EMERGENCY STOP: halt all new processing and publishing now?") && control("emergency_stop", "Emergency stop engaged")}><OctagonAlert size={15} /> EMERGENCY STOP</Button>
          )}
          <Button variant="ghost" disabled={!!busy} onClick={() => act("tick", () => api("/api/workforce/tick", { method: "POST" }), "Ran one orchestration cycle")} title="Run one queue cycle now (the worker does this continuously)">
            <RefreshCw size={15} className={busy === "tick" ? "animate-spin" : ""} /> Run cycle
          </Button>
          <div className="ml-auto flex flex-wrap items-end gap-2">
            <Field label="DAILY BUDGET (USD)" className="w-36">
              <Input type="number" min={0} step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} disabled={!isAdmin} />
            </Field>
            <Field label="AGENT CONCURRENCY" className="w-32">
              <Input type="number" min={1} max={16} value={conc} onChange={(e) => setConc(e.target.value)} disabled={!isAdmin} />
            </Field>
            <Button disabled={!!busy || !isAdmin} onClick={() => act("limits", () => api("/api/settings", { method: "PATCH", json: { limits: { daily_spend_limit_usd: Number(budget), concurrent_jobs: Number(conc) } } }), "Limits saved")}>Save</Button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
          <span>Spent today (paid services): <b className="num text-fg">{usd(d.spent_today_usd, 4)}</b> / {usd(d.limits.daily_spend_limit_usd)}</span>
          <span>Paid services: {d.limits.paid_services_authorized ? <Badge tone="yellow">authorized</Badge> : <Badge tone="gray">not authorized</Badge>}</span>
          <span>Mode: <b className="text-fg">{s.autonomy_mode.replace("_", "-")}</b></span>
          <span>Queue: {Object.entries(d.queue).filter(([, n]) => n).map(([k, n]) => `${k.replace("_", " ")} ${n}`).join(" · ") || "empty"}</span>
        </div>
        {msg && <p className={cn("mt-2 whitespace-pre-line text-xs", msg.tone === "ok" ? "text-accent" : "text-err")} role="status">{msg.text}</p>}
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Received today" value={usd(d.received.today)} tone="accent" sub="cash received" />
        <Stat label="Received this week" value={usd(d.received.week)} tone="accent" />
        <Stat label="Received this month" value={usd(d.received.month)} tone="accent" />
        <Stat label="Lifetime received" value={usd(d.received.lifetime)} tone="accent" />
        <Stat label="Pending approved" value={usd(d.pending_approved_usd)} tone="blue" sub="approved, not yet paid" />
        <Stat label="Estimated rewards" value={usd(d.estimated_usd)} sub={<><Label kind="prediction" /> not cash</>} />
        <Stat label="Eligible views" value={num(d.eligible_views)} sub="manually recorded" />
        <Stat label="Clips produced" value={num(d.clips_produced)} />
        <Stat label="Clips published" value={num(d.clips_published)} />
        <Stat label="Approval rate" value={pct(d.approval_rate)} />
        <Stat label="Active agents" value={`${d.active_agents}/${d.total_agents}`} />
        <Stat label="Active campaigns" value={num(d.active_campaigns)} />
        <Stat label="Operating expenses" value={usd(d.operating_expenses_usd, 4)} tone="warn" />
        <Stat label="Net realized profit" value={usd(d.net_realized_usd)} tone={d.net_realized_usd < 0 ? "err" : "accent"} sub="received − expenses" />
        <Stat label="Office" value={`L${d.office.current.level}`} sub={d.office.current.name} className="col-span-2" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Revenue — received cash vs expenses"
            sub="Only recorded payouts count as received."
            action={
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label="Bucket">
                  {(["day", "week", "month"] as const).map((b) => (
                    <button key={b} onClick={() => setBucket(b)} className={cn("rounded-md px-2 py-1 text-xs", bucket === b ? "bg-accent/15 text-accent" : "text-muted")}>{b === "day" ? "Daily" : b === "week" ? "Weekly" : "Monthly"}</button>
                  ))}
                </div>
                <Select aria-label="Date range" className="h-8 w-28 py-0 text-xs" value={range} onChange={(e) => setRange(e.target.value)}>
                  {RANGES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
                </Select>
                {range === "custom" && (
                  <>
                    <Input aria-label="From" type="date" className="h-8 w-36 py-0 text-xs" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                    <Input aria-label="To" type="date" className="h-8 w-36 py-0 text-xs" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
                  </>
                )}
              </div>
            }
          />
          <div className="p-3">
            <CashFlowChart data={series} />
            <div className="mt-3 text-xs font-semibold text-muted">Cumulative realized net</div>
            <NetLineChart data={series} height={150} />
            <FlowTable data={series} />
          </div>
        </Card>

        <Card className="flex max-h-[640px] flex-col">
          <CardHeader title="Live event log" sub="Real agent and system events (polled every 5s)" action={<Zap size={14} className="text-accent" />} />
          <ol className="flex-1 overflow-y-auto px-3 py-2 text-xs" aria-live="polite">
            {events.length === 0 && <li className="py-6 text-center text-muted">No events yet. Import a campaign in Campaign Radar to begin.</li>}
            {events.map((e) => (
              <li key={e.id} className="flex gap-2 border-b border-line/40 py-1.5">
                <span className={cn("mt-1 h-1.5 w-1.5 shrink-0 rounded-full", e.level === "error" ? "bg-err" : e.level === "warn" ? "bg-warn" : e.level === "success" ? "bg-accent" : "bg-accent-2")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="text-fg">{e.message}</div>
                  <div className="num text-[10px] text-muted">{e.event_type} · <Ago iso={e.created_at} /></div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card className="mt-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div>
            <span className="font-semibold">{d.office.current.name}</span>
            <span className="text-muted"> — {d.office.next ? `${usd(d.office.next.threshold - d.received.lifetime)} more received to unlock ${d.office.next.name}` : "top level reached"}</span>
          </div>
          <Link href="/office" className="text-xs text-accent-2">Open Virtual Office →</Link>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line/60" role="progressbar" aria-valuenow={Math.round(d.office.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent" style={{ width: `${d.office.progress * 100}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-muted">Office upgrades are cosmetic and never increase spending.</p>
      </Card>
    </div>
  );
}
