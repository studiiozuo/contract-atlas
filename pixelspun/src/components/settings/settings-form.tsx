"use client";
import { Ago, When } from "../agents/time";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileText, Plus, Save, ShieldAlert, Trash2 } from "lucide-react";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Empty, Field, Input, PageHeader, Select, Table } from "../ui";
import { usd } from "@/lib/format";
import type { BudgetLimits, OrgSettings, SocialAccount } from "@/lib/db/types";

interface Data {
  settings: OrgSettings; limits: BudgetLimits; accounts: SocialAccount[];
  members: { id: string; role: string; name: string; email: string; since: string }[];
  audit: { id: string; at: string; actor: string; action: string; subject: string; details: string }[];
}
const MODES = [
  { v: "manual", l: "A · Manual", d: "Agents research, analyze and prepare recommendations. You approve every render, publication and submission. Nothing leaves the system without a human click." },
  { v: "semi_autonomous", l: "B · Semi-autonomous", d: "Agents may automatically create clip projects and renders for high-scoring moments (≥ the auto-render score) inside budget and render limits. Publishing, submissions and any spending still need your signed approval." },
  { v: "autopilot", l: "C · Autopilot (bounded)", d: "Agents run the full pre-publication pipeline continuously within hard limits: daily render cap, concurrency, spend ceiling ($0 unless the owner authorizes paid services), quality threshold. Publication still requires a signed human approval of the exact rendered clip — autopilot never posts, submits or spends without one. Owner only." },
] as const;

export function SettingsForm({ data, role }: { data: Data; role: string }) {
  const router = useRouter();
  const isAdmin = role === "admin" || role === "owner";
  const isOwner = role === "owner";
  const [st, setSt] = useState(data.settings);
  const [lim, setLim] = useState(data.limits);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; at: string } | null>(null);
  const [acct, setAcct] = useState({ platform: "tiktok", handle: "", display_name: "", daily_post_limit: "3" });
  const [report, setReport] = useState<Record<string, unknown> | null>(null);

  async function run(id: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(id);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok, at: id });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: errText(e), at: id });
    } finally {
      setBusy(null);
    }
  }
  const note = (id: string) => msg?.at === id && <p role="status" className={cn("whitespace-pre-line text-xs", msg.ok ? "text-accent" : "text-err")}>{msg.text}</p>;
  const n = (v: string) => (v === "" ? 0 : Number(v));
  const spendRaise = (k: "daily_spend_limit_usd" | "max_daily_tokens" | "max_campaign_exposure_usd") => lim[k] > data.limits[k];
  const needsOwner = !isOwner && (spendRaise("daily_spend_limit_usd") || spendRaise("max_daily_tokens") || spendRaise("max_campaign_exposure_usd") || (lim.paid_services_authorized && !data.limits.paid_services_authorized));

  return (
    <div>
      <PageHeader n="11" title="Settings" sub={<>Your role: <Badge tone={isOwner ? "green" : isAdmin ? "blue" : "gray"}>{role}</Badge> {!isAdmin && "— read-only (admin or owner required to change settings)."}</>} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Autonomy mode" sub="Human approval is always required before anything is published." />
          <fieldset className="space-y-2 p-4" disabled={!isAdmin}>
            <legend className="sr-only">Autonomy mode</legend>
            {MODES.map((m) => {
              const locked = m.v === "autopilot" && !isOwner;
              return (
                <label key={m.v} className={cn("block cursor-pointer rounded-lg border p-3", st.autonomy_mode === m.v ? "border-accent/60 bg-accent/5" : "border-line", locked && "cursor-not-allowed opacity-60")}>
                  <div className="flex items-center gap-2">
                    <input type="radio" name="mode" value={m.v} checked={st.autonomy_mode === m.v} disabled={locked} onChange={() => setSt({ ...st, autonomy_mode: m.v })} className="accent-[#39F5AC]" />
                    <span className="text-sm font-semibold">{m.l}</span>
                    {locked && <Badge tone="gray">owner only</Badge>}
                  </div>
                  <p className="mt-1 pl-6 text-xs text-muted">{m.d}</p>
                </label>
              );
            })}
          </fieldset>
          <CardHeader title="Workflow thresholds & schedule" />
          <fieldset className="grid grid-cols-2 gap-3 p-4" disabled={!isAdmin}>
            <Field label="Quality minimum score (50–100)"><Input type="number" min={50} max={100} value={st.quality_min_score} onChange={(e) => setSt({ ...st, quality_min_score: n(e.target.value) })} /></Field>
            <Field label="Auto-render viral score (0–100)" hint="Mode B/C only"><Input type="number" min={0} max={100} value={st.viral_auto_render_min} onChange={(e) => setSt({ ...st, viral_auto_render_min: n(e.target.value) })} /></Field>
            <Field label="Daily report hour (UTC)"><Input type="number" min={0} max={23} value={st.report_hour_utc} onChange={(e) => setSt({ ...st, report_hour_utc: n(e.target.value) })} /></Field>
            <Field label="Daily report">
              <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={st.report_enabled} onChange={(e) => setSt({ ...st, report_enabled: e.target.checked })} className="accent-[#39F5AC]" /> Enabled</label>
            </Field>
            <Field label="Income target (USD)" hint="Used by the target planner. A goal, not a forecast."><Input type="number" min={0} step="1" value={st.income_target_usd} onChange={(e) => setSt({ ...st, income_target_usd: n(e.target.value) })} /></Field>
            <Field label="Est. compute cost / render minute (USD)" hint="Local FFmpeg cost estimate for profitability; not a payment."><Input type="number" min={0} max={10} step="0.001" value={st.estimated_compute_cost_per_render_minute_usd} onChange={(e) => setSt({ ...st, estimated_compute_cost_per_render_minute_usd: n(e.target.value) })} /></Field>
          </fieldset>
          <div className="flex items-center gap-3 px-4 pb-4">
            <Button variant="primary" disabled={!isAdmin || !!busy} onClick={() => run("settings", () => api("/api/settings", { method: "PATCH", json: { settings: { autonomy_mode: st.autonomy_mode, quality_min_score: st.quality_min_score, viral_auto_render_min: st.viral_auto_render_min, report_hour_utc: st.report_hour_utc, report_enabled: st.report_enabled, income_target_usd: st.income_target_usd, estimated_compute_cost_per_render_minute_usd: st.estimated_compute_cost_per_render_minute_usd } } }), "Settings saved")}><Save size={14} /> Save settings</Button>
            {note("settings")}
          </div>
        </Card>

        <Card>
          <CardHeader title="Budget & limits" sub="Paid API spending defaults to $0. Nothing is ever purchased automatically." />
          <div className="mx-4 mt-4 flex gap-2 rounded-lg border border-warn/40 bg-warn/10 p-3 text-xs text-warn">
            <ShieldAlert size={16} className="shrink-0" />
            <p>Paid services (Claude API, cloud rendering, generation credits) stay disabled until the <b>owner</b> authorizes them. Raising any spend limit or enabling paid services is recorded as a signed budget authorization in the audit log. Reaching an office milestone never raises spending.</p>
          </div>
          <fieldset className="grid grid-cols-2 gap-3 p-4" disabled={!isAdmin}>
            <Field label="Daily spend limit (USD)"><Input type="number" min={0} step="0.01" value={lim.daily_spend_limit_usd} onChange={(e) => setLim({ ...lim, daily_spend_limit_usd: n(e.target.value) })} /></Field>
            <Field label="Paid services">
              <label className={cn("flex h-10 items-center gap-2 text-sm", !isOwner && !lim.paid_services_authorized && "opacity-60")}>
                <input type="checkbox" checked={lim.paid_services_authorized} disabled={!isOwner && !lim.paid_services_authorized} onChange={(e) => setLim({ ...lim, paid_services_authorized: e.target.checked })} className="accent-[#FBBF24]" />
                {lim.paid_services_authorized ? "Authorized" : "Not authorized"}
              </label>
            </Field>
            <Field label="Daily render limit"><Input type="number" min={0} max={1000} value={lim.daily_render_limit} onChange={(e) => setLim({ ...lim, daily_render_limit: n(e.target.value) })} /></Field>
            <Field label="Agent concurrency (1–16)"><Input type="number" min={1} max={16} value={lim.concurrent_jobs} onChange={(e) => setLim({ ...lim, concurrent_jobs: n(e.target.value) })} /></Field>
            <Field label="Max source length (seconds)" hint={`${(lim.max_source_seconds / 3600).toFixed(2)} h`}><Input type="number" min={60} max={86400} value={lim.max_source_seconds} onChange={(e) => setLim({ ...lim, max_source_seconds: n(e.target.value) })} /></Field>
            <Field label="Max daily API tokens" hint="0 = no AI calls"><Input type="number" min={0} value={lim.max_daily_tokens} onChange={(e) => setLim({ ...lim, max_daily_tokens: n(e.target.value) })} /></Field>
            <Field label="Max campaign exposure (USD)"><Input type="number" min={0} step="0.01" value={lim.max_campaign_exposure_usd} onChange={(e) => setLim({ ...lim, max_campaign_exposure_usd: n(e.target.value) })} /></Field>
            <Field label="Max storage (GB)"><Input type="number" min={0.1} step="0.1" value={+(lim.max_storage_bytes / 1e9).toFixed(2)} onChange={(e) => setLim({ ...lim, max_storage_bytes: Math.round(n(e.target.value) * 1e9) })} /></Field>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
            <Button variant="primary" disabled={!isAdmin || !!busy || needsOwner} title={needsOwner ? "Only the owner can raise spend limits" : ""} onClick={() => {
              const raising = lim.paid_services_authorized && !data.limits.paid_services_authorized;
              if (raising && !confirm("Authorize paid services? This allows agents to spend up to the daily limit on paid APIs. A signed authorization will be recorded.")) return;
              run("limits", () => api("/api/settings", { method: "PATCH", json: { limits: { daily_spend_limit_usd: lim.daily_spend_limit_usd, paid_services_authorized: lim.paid_services_authorized, daily_render_limit: lim.daily_render_limit, concurrent_jobs: lim.concurrent_jobs, max_source_seconds: lim.max_source_seconds, max_daily_tokens: lim.max_daily_tokens, max_campaign_exposure_usd: lim.max_campaign_exposure_usd, max_storage_bytes: lim.max_storage_bytes } } }), "Limits saved");
            }}><Save size={14} /> Save limits</Button>
            {needsOwner && <span className="text-xs text-warn">Raising spend requires the owner.</span>}
            {note("limits")}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Social accounts" sub="Accounts you already own and operate. Publishing is manual; PixelSpun never creates accounts, automates posting or engagement." />
          {data.accounts.length === 0 ? <div className="p-4"><Empty title="No accounts recorded">Add the handles you post from to enforce per-account daily post limits.</Empty></div> : (
            <Table head={["Platform", "Handle", "Daily limit", "Connection", "Status", ""]}>
              {data.accounts.map((a) => (
                <tr key={a.id}>
                  <td className="text-xs capitalize">{a.platform}</td>
                  <td className="text-xs">@{a.handle}</td>
                  <td className="num text-xs">{a.daily_post_limit}/day</td>
                  <td><Badge>{a.connection}</Badge></td>
                  <td><Badge tone={a.status === "active" ? "green" : "gray"}>{a.status}</Badge></td>
                  <td>{isAdmin && a.status === "active" && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => run("acct", () => api(`/api/social-accounts/${a.id}`, { method: "DELETE" }), "Account disabled")}><Trash2 size={12} /> Disable</Button>}</td>
                </tr>
              ))}
            </Table>
          )}
          {isAdmin && (
            <form className="grid grid-cols-2 gap-2 border-t border-line/70 p-4 2xl:grid-cols-5" onSubmit={(e) => { e.preventDefault(); run("acct", () => api("/api/social-accounts", { method: "POST", json: { ...acct, daily_post_limit: Number(acct.daily_post_limit) } }).then(() => setAcct({ ...acct, handle: "", display_name: "" })), "Account added"); }}>
              <Select aria-label="Platform" value={acct.platform} onChange={(e) => setAcct({ ...acct, platform: e.target.value })}>
                <option value="tiktok">TikTok</option><option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="other">Other</option>
              </Select>
              <Input aria-label="Handle" placeholder="@handle" required value={acct.handle} onChange={(e) => setAcct({ ...acct, handle: e.target.value })} />
              <Input aria-label="Display name" placeholder="Display name" value={acct.display_name} onChange={(e) => setAcct({ ...acct, display_name: e.target.value })} />
              <Input aria-label="Daily post limit" type="number" min={1} max={20} value={acct.daily_post_limit} onChange={(e) => setAcct({ ...acct, daily_post_limit: e.target.value })} />
              <Button disabled={!!busy}><Plus size={14} /> Add</Button>
              <div className="col-span-full">{note("acct")}</div>
            </form>
          )}
        </Card>

        <Card>
          <CardHeader title="Daily report" sub={`Filed automatically at ${String(st.report_hour_utc).padStart(2, "0")}:00 UTC when enabled. Revenue = received payouts only.`}
            action={<div className="flex gap-2">
              <Button size="sm" disabled={!!busy} onClick={() => run("report", async () => setReport((await api<{ report: Record<string, unknown> }>("/api/report")).report), "Preview loaded")}><FileText size={13} /> Preview</Button>
              {role !== "viewer" && <Button size="sm" variant="primary" disabled={!!busy} onClick={() => run("report", () => api("/api/report", { method: "POST" }), "Report queued — Ada will file it on the next cycle")}>File report now</Button>}
            </div>} />
          <div className="p-4">
            {note("report")}
            {report ? <ReportView r={report} /> : <p className="text-xs text-muted">Load a preview of today&apos;s report.</p>}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Members" />
        <Table head={["Name", "Email", "Role", "Since"]}>
          {data.members.map((m) => (
            <tr key={m.id}><td className="text-sm">{m.name}</td><td className="text-xs text-muted">{m.email}</td><td><Badge tone={m.role === "owner" ? "green" : m.role === "admin" ? "blue" : "gray"}>{m.role}</Badge></td><td className="num text-xs"><When iso={m.since} date /></td></tr>
          ))}
        </Table>
      </Card>

      <Card className="mt-4">
        <CardHeader title="Audit log" sub="Latest 100 actions (append-only)" />
        {data.audit.length === 0 ? <div className="p-4"><Empty title="No audit entries" /></div> : (
          <Table head={["When", "Actor", "Action", "Subject", "Details"]}>
            {data.audit.map((a) => (
              <tr key={a.id} className="align-top">
                <td className="num whitespace-nowrap text-xs" title={a.at}><Ago iso={a.at} /></td>
                <td className="text-xs">{a.actor}</td>
                <td className="num text-xs">{a.action}</td>
                <td className="num text-xs text-muted">{a.subject}</td>
                <td className="num max-w-[360px] break-all text-[11px] text-muted">{a.details === "{}" ? "" : a.details}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

function ReportView({ r }: { r: Record<string, unknown> }) {
  const rows: [string, string][] = [
    ["Date", String(r.date)],
    ["Campaigns discovered / activated", `${r.campaigns_discovered} / ${r.campaigns_activated}`],
    ["Clips produced / published", `${r.clips_produced} / ${r.clips_published}`],
    ["Eligible views (recorded)", String(r.eligible_views)],
    ["Submissions approved", String(r.submissions_approved)],
    ["Rewards received", usd(r.rewards_received_usd as number)],
    ["Operating costs", usd(r.operating_costs_usd as number, 4)],
    ["Realized net profit", usd(r.realized_net_profit_usd as number)],
    ["Top campaign", String(r.highest_performing_campaign ?? "—")],
    ["Top clip", String(r.highest_performing_clip ?? "—")],
  ];
  const list = (k: string) => (r[k] as string[]) ?? [];
  return (
    <div className="space-y-3 text-xs">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="num">{v}</dd></div>)}</dl>
      <div><div className="font-semibold">Problems requiring attention</div><ul className="mt-1 list-disc pl-4 text-warn">{list("problems_requiring_attention").length ? list("problems_requiring_attention").map((p) => <li key={p}>{p}</li>) : <li className="list-none text-muted">None</li>}</ul></div>
      <div><div className="font-semibold">Recommended next actions</div><ul className="mt-1 list-disc pl-4">{list("recommended_next_actions").length ? list("recommended_next_actions").map((p) => <li key={p}>{p}</li>) : <li className="list-none text-muted">None</li>}</ul></div>
      <p className="text-muted">{String(r.notes ?? "")}</p>
    </div>
  );
}
