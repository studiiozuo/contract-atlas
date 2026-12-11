"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Target, Undo2 } from "lucide-react";
import { api, ApiError, errText } from "../api";
import { CashFlowChart, FlowTable, NetLineChart, VIZ } from "../charts";
import { Badge, Button, Card, CardHeader, cn, Empty, Field, Input, Label, PageHeader, Select, Stat, statusTone, Table } from "../ui";
import type { RevenueView } from "@/lib/views/revenue";
import { num, pct, usd } from "@/lib/format";

const RANGES = [{ v: "7d", l: "7 days" }, { v: "30d", l: "30 days" }, { v: "90d", l: "90 days" }, { v: "365d", l: "1 year" }, { v: "all", l: "All time" }, { v: "custom", l: "Custom…" }];
const FRIENDLY: Record<string, string> = {
  duplicate_payout: "A payout with this reference is already recorded.",
  submission_not_approved: "Only submissions the campaign approved can be marked paid.",
  future_date: "A payout cannot be received in the future.",
  already_reversed: "This payout was already reversed.",
};
// A date-only value for today would resolve to 12:00 UTC and could be "in the future" — send the current time instead.
const receivedAt = (d: string) => (d === new Date().toISOString().slice(0, 10) ? new Date().toISOString() : d);
const msgOf = (e: unknown) => (e instanceof ApiError && FRIENDLY[e.code] ? `${FRIENDLY[e.code]} (${e.status})` : errText(e));

export function RevenueCenter({ view, query, range, from, to, role }: { view: RevenueView; query: string; range: string; from: string; to: string; role: string }) {
  const router = useRouter();
  const path = usePathname();
  const [r, setR] = useState(range);
  const [custom, setCustom] = useState({ from, to });
  const isAdmin = role === "admin" || role === "owner";
  const s = view.summary;
  const go = (q: string) => router.push(`${path}?${q}`);

  return (
    <div>
      <PageHeader
        n="08"
        title="Revenue Center"
        sub="Received cash is the only revenue. Estimates, submissions and approvals are tracked separately and never counted as cash."
        action={
          <div className="flex flex-wrap items-end gap-2">
            <Select aria-label="Date range" className="h-9 w-32 text-xs" value={r} onChange={(e) => { setR(e.target.value); if (e.target.value !== "custom") go(`range=${e.target.value}`); }}>
              {RANGES.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}
            </Select>
            {r === "custom" && (
              <>
                <Input aria-label="From" type="date" className="h-9 w-36 text-xs" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                <Input aria-label="To" type="date" className="h-9 w-36 text-xs" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
                <Button size="sm" disabled={!custom.from || !custom.to} onClick={() => go(`from=${custom.from}&to=${custom.to}`)}>Apply</Button>
              </>
            )}
          </div>
        }
      />

      {/* separated ledgers */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="Received (cash)" value={usd(s.received_usd)} tone="accent" sub={<Label kind="received" />} />
        <Stat label="Approved, unpaid" value={usd(s.pending_approved_usd)} tone="blue" sub="approved — not cash yet" />
        <Stat label="Approved (period)" value={usd(s.approved_usd)} sub="campaign-approved amounts" />
        <Stat label="Submitted" value={usd(s.submitted_usd)} sub={<><Label kind="estimate" /> not cash</>} />
        <Stat label="Estimated Δ" value={usd(s.estimated_usd)} sub={<><Label kind="prediction" /> not cash</>} />
        <Stat label="Rejected" value={usd(s.rejected_usd)} tone="err" sub="estimates lost" />
        <Stat label="Expenses" value={usd(s.expenses_usd, 4)} tone="warn" />
        <Stat label="Net realized" value={usd(s.realized_net_usd)} tone={s.realized_net_usd < 0 ? "err" : "accent"} sub="received − expenses" />
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
        <span>Approval rate: <b className="num text-fg">{pct(s.approval_rate)}</b></span>
        <span>Average payout delay: <b className="num text-fg">{s.avg_payout_delay_days === null ? "—" : `${s.avg_payout_delay_days} days`}</b></span>
        <span>Lifetime received: <b className="num text-fg">{usd(view.lifetime_received_usd)}</b></span>
        <span className="flex flex-wrap items-center gap-2">
          Export CSV:
          {["ledger", "campaigns", "clips", "expenses"].map((t) => (
            <a key={t} href={`/api/export?type=${t}&${query}`} className="inline-flex items-center gap-1 text-accent-2"><Download size={12} />{t}</a>
          ))}
        </span>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Cash flow — received vs expenses" sub="Daily buckets over the selected range" />
          <div className="p-3">
            <CashFlowChart data={view.cash_flow} />
            <div className="mt-3 text-xs font-semibold text-muted">Cumulative realized net</div>
            <NetLineChart data={view.cash_flow} height={150} />
            <FlowTable data={view.cash_flow} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Expenses by category" sub="All recorded operating costs (lifetime)" />
          <div className="p-3">
            {view.expenses_by_category.length ? (
              <>
                {view.expenses_by_category.some((e) => e.usd > 0) && <div style={{ height: 180 }} role="img" aria-label="Expenses by category">
                  <ResponsiveContainer>
                    <BarChart data={view.expenses_by_category} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                      <CartesianGrid stroke={VIZ.grid} strokeOpacity={0.5} horizontal={false} />
                      <XAxis type="number" stroke={VIZ.grid} tick={{ fill: VIZ.axis, fontSize: 11 }} tickLine={false} tickFormatter={(v) => `$${v}`} />
                      <YAxis type="category" dataKey="category" stroke={VIZ.grid} tick={{ fill: VIZ.axis, fontSize: 11 }} tickLine={false} width={80} />
                      <Tooltip contentStyle={{ background: "#0D1524", border: `1px solid ${VIZ.grid}`, borderRadius: 8, fontSize: 12 }} itemStyle={{ color: VIZ.text }} labelStyle={{ color: VIZ.axis }} cursor={{ fill: "rgba(135,150,172,0.08)" }} formatter={(v) => `$${Number(v).toFixed(4)}`} />
                      <Bar dataKey="usd" name="Expenses" fill={VIZ.expenses} radius={[0, 4, 4, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>}
                <Table head={["Category", "USD"]} className="mt-2">
                  {view.expenses_by_category.map((e) => <tr key={e.category}><td>{e.category}</td><td className="num">{usd(e.usd, 4)}</td></tr>)}
                </Table>
              </>
            ) : <p className="py-8 text-center text-sm text-muted">No expenses recorded.</p>}
          </div>
        </Card>
      </div>

      <TargetPlanner view={view} isAdmin={isAdmin} />

      <Card className="mt-4">
        <CardHeader title="Per campaign" sub="Received cash and recorded costs for the selected range" />
        {view.per_campaign.length ? (
          <Table head={["Campaign", "Status", "Received", "Cost", "Profit", "Subs", "Eligible views", "$/1k eligible"]}>
            {view.per_campaign.map((c) => (
              <tr key={c.id}>
                <td className="max-w-[220px] truncate">{c.name}</td>
                <td><Badge tone={statusTone(c.status)}>{c.status}</Badge></td>
                <td className="num text-accent">{usd(c.received_usd)}</td>
                <td className="num">{usd(c.cost_usd, 4)}</td>
                <td className={cn("num", c.profit_usd < 0 && "text-err")}>{usd(c.profit_usd)}</td>
                <td className="num">{c.submissions}</td>
                <td className="num">{num(c.eligible_views)}</td>
                <td className="num">{c.reward_per_1k_eligible === null ? "—" : usd(c.reward_per_1k_eligible, 3)}</td>
              </tr>
            ))}
          </Table>
        ) : <div className="p-4"><Empty title="No campaigns yet" /></div>}
      </Card>

      <Card className="mt-4">
        <CardHeader title="Per clip" sub="Estimated and approved amounts are not cash; only Received is." />
        {view.per_clip.length ? (
          <Table head={["Clip", "Platform", "Views", "Status", "Estimated", "Approved", "Received", "Cost", "Profit"]}>
            {view.per_clip.map((c) => (
              <tr key={c.post_id}>
                <td className="max-w-[220px] truncate"><a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-accent-2">{c.title || c.url}</a></td>
                <td>{c.platform}</td>
                <td className="num">{num(c.views)}</td>
                <td><Badge tone={statusTone(c.status)}>{c.status.replace("_", " ")}</Badge></td>
                <td className="num text-muted">{usd(c.estimated_usd)}</td>
                <td className="num">{usd(c.approved_usd)}</td>
                <td className="num text-accent">{usd(c.received_usd)}</td>
                <td className="num">{usd(c.cost_usd, 4)}</td>
                <td className={cn("num", c.profit_usd < 0 && "text-err")}>{usd(c.profit_usd)}</td>
              </tr>
            ))}
          </Table>
        ) : <div className="p-4"><Empty title="No published clips yet" /></div>}
      </Card>

      <Payouts view={view} isAdmin={isAdmin} />
    </div>
  );
}

function TargetPlanner({ view, isAdmin }: { view: RevenueView; isAdmin: boolean }) {
  const router = useRouter();
  const [target, setTarget] = useState(String(view.income_target_usd));
  const [msg, setMsg] = useState<string | null>(null);
  const p = view.plan;
  async function save() {
    setMsg(null);
    try {
      await api("/api/settings", { method: "PATCH", json: { settings: { income_target_usd: Number(target) } } });
      router.refresh();
    } catch (e) {
      setMsg(errText(e));
    }
  }
  return (
    <Card className="mt-4">
      <CardHeader title="Income target planner" sub="A plan built from recorded campaign rates. It is not a forecast of cash." action={<Target size={16} className="text-accent-2" />} />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Target (USD, lifetime received)" className="w-48"><Input type="number" min={0} step="1" value={target} onChange={(e) => setTarget(e.target.value)} disabled={!isAdmin} /></Field>
          <Button disabled={!isAdmin} onClick={save}>Save target</Button>
          <div className="text-xs text-muted">
            Received so far <b className="num text-fg">{usd(p.already_received_usd)}</b> · remaining <b className="num text-fg">{usd(p.remaining_usd)}</b> ·{" "}
            {p.feasible ? <Badge tone="green">coverable by current campaigns</Badge> : <Badge tone="yellow">{usd(p.unallocated_usd)} not coverable by current campaigns</Badge>}
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-line/60" role="progressbar" aria-label="Progress to income target" aria-valuenow={Math.round(Math.min(1, p.target_usd ? p.already_received_usd / p.target_usd : 0) * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, p.target_usd ? (p.already_received_usd / p.target_usd) * 100 : 0)}%` }} />
        </div>
        {msg && <p className="text-xs text-err">{msg}</p>}
        {p.rows.length ? (
          <Table head={["Campaign", "Rate /1k", "Allocated", "Eligible views needed", "Clips needed", "Limited by"]}>
            {p.rows.map((x) => (
              <tr key={x.campaign_id}>
                <td>{x.name}</td>
                <td className="num">{usd(x.rate_per_1k_usd)}</td>
                <td className="num">{usd(x.allocated_usd)}</td>
                <td className="num">{num(x.eligible_views_needed)}</td>
                <td className="num">{x.clips_needed === null ? "—" : num(x.clips_needed)}</td>
                <td className="text-xs text-muted">{x.limited_by ?? "—"}</td>
              </tr>
            ))}
          </Table>
        ) : null}
        <p className="text-[11px] text-muted">
          {p.note} Average eligible views per measured clip: {view.avg_eligible_views_per_clip === null ? "no measured clips yet" : num(view.avg_eligible_views_per_clip)}.
        </p>
      </div>
    </Card>
  );
}

function Payouts({ view, isAdmin }: { view: RevenueView; isAdmin: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: msgOf(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mt-4">
      <CardHeader title="Manual reconciliation — received payouts" sub="Record cash only when it has actually arrived. Reference numbers must be unique." />
      <div className="grid gap-4 p-4 xl:grid-cols-5">
        <form
          className="grid gap-2 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-1"
          onSubmit={async (e) => {
            e.preventDefault();
            const target = e.currentTarget;
            const f = Object.fromEntries(new FormData(target)) as Record<string, string>;
            const ok = await run(() => api("/api/payouts", { method: "POST", json: { amount_usd: Number(f.amount_usd), payout_reference: f.payout_reference, received_at: receivedAt(f.received_at), payer: f.payer, campaign_submission_id: f.campaign_submission_id || null, note: f.note } }), "Payout recorded as received cash.");
            if (ok) target.reset();
          }}
        >
          <div className="text-xs font-semibold sm:col-span-2 xl:col-span-1">Record received payout {!isAdmin && <span className="text-muted">(admin only)</span>}</div>
          <Field label="Amount received (USD)"><Input name="amount_usd" type="number" min={0.01} step="0.01" required /></Field>
          <Field label="Payout reference"><Input name="payout_reference" required minLength={3} maxLength={200} placeholder="Transfer / transaction ID" /></Field>
          <Field label="Received on"><Input name="received_at" type="date" required max={new Date().toISOString().slice(0, 10)} /></Field>
          <Field label="Payer"><Input name="payer" maxLength={200} placeholder="e.g. Whop" /></Field>
          <Field label="Approved submission (optional)" className="sm:col-span-2 xl:col-span-1">
            <Select name="campaign_submission_id" defaultValue="">
              <option value="">Not linked</option>
              {view.approved_submissions.map((x) => <option key={x.id} value={x.id}>{x.label.slice(0, 80)} — {usd(x.approved_reward_usd)}</option>)}
            </Select>
          </Field>
          <Field label="Note" className="sm:col-span-2 xl:col-span-1"><Input name="note" maxLength={1000} /></Field>
          <Button variant="primary" disabled={!isAdmin || busy} className="sm:col-span-2 xl:col-span-1">Record payout</Button>
          {msg && <p role="status" className={cn("whitespace-pre-line text-xs sm:col-span-2 xl:col-span-1", msg.ok ? "text-accent" : "text-err")}>{msg.text}</p>}
        </form>
        <div className="min-w-0 xl:col-span-3">
          {view.payouts.length ? (
            <Table head={["Received", "Kind", "Amount", "Reference", "Campaign", ""]}>
              {view.payouts.map((p) => (
                <tr key={p.id}>
                  <td className="num whitespace-nowrap text-xs">{p.received_at.slice(0, 10)}</td>
                  <td><Badge tone={p.kind === "payout" ? "green" : "red"}>{p.kind}</Badge></td>
                  <td className={cn("num", p.amount_usd < 0 ? "text-err" : "text-accent")}>{usd(p.amount_usd)}</td>
                  <td className="num max-w-[140px] truncate text-xs" title={p.payout_reference}>{p.payout_reference}</td>
                  <td className="max-w-[140px] truncate text-xs">{p.campaign || "—"}</td>
                  <td>
                    {p.kind === "payout" && !p.reversed && isAdmin && (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
                        const reason = prompt("Reason for reversing this payout (e.g. chargeback, recorded in error):");
                        if (reason && reason.trim().length >= 3) run(() => api(`/api/payouts/${p.id}/reverse`, { method: "POST", json: { reason } }), "Payout reversed.");
                      }}><Undo2 size={13} /> Reverse</Button>
                    )}
                    {p.reversed && <span className="text-[11px] text-muted">reversed</span>}
                  </td>
                </tr>
              ))}
            </Table>
          ) : <Empty title="No payouts recorded">Approved rewards become revenue only after you record the received payout here.</Empty>}
        </div>
      </div>
    </Card>
  );
}
