"use client";
import { When, utc } from "./when";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, CircleAlert, CircleX, ExternalLink, Pause, Pencil, RefreshCw, ShieldQuestion, XCircle } from "lucide-react";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Empty, Label, statusTone } from "../ui";
import { num, pct, secs, usd } from "@/lib/format";
import type { Campaign, CampaignRule, SourceAsset } from "@/lib/db/types";
import { CampaignForm } from "./campaign-form";
import { ActivateButton, complianceTone, complOf, StatusBadge, STATUS_HELP } from "./shared";

// component weights (DEFAULT_WEIGHTS in lib/engine/finance.ts)
const WEIGHT_MAX: Record<string, number> = { rate: 30, budget: 20, time: 15, approval: 15, net: 20 };

interface QualFull {
  kind: "prediction"; basis: string; est_eligible_views_per_clip: number; approval_probability: number; gross_reward_per_clip_usd: number; expected_reward_per_clip_usd: number;
  production_cost_per_clip_usd: number; expected_net_per_clip_usd: number; budget_exhaustion_risk: string; payout_uncertainty: string; min_payout_reachable_with_clips: number | null;
  profitability_score: number; components: Record<string, number>; notes: string[]; computed_at: string;
}

export function CampaignDetail({ campaign: c, rules, sources, pendingApprovalId, humanApproved, checks, canEdit }: {
  campaign: Campaign; rules: CampaignRule[]; sources: SourceAsset[]; pendingApprovalId: string | null; humanApproved: boolean;
  checks: { id: string; type: string; status: string; error: string | null }[]; canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const q = c.qualification as unknown as QualFull | null;
  const comp = complOf(c);

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      setEditing(false);
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }
  const post = (path: string, json?: unknown) => () => api(`/api/campaigns/${c.id}/${path}`, { method: "POST", json });

  const terms: [string, React.ReactNode][] = [
    ["Official URL", c.official_url ? <a className="inline-flex items-center gap-1 break-all text-accent-2" href={c.official_url} target="_blank" rel="noopener noreferrer nofollow">{c.official_url}<ExternalLink size={11} /></a> : "—"],
    ["Advertiser", c.advertiser || "—"], ["Category", c.category], ["Platforms", c.platforms.join(", ") || "—"],
    ["Rate / 1k eligible views", usd(c.rate_per_1k_usd)], ["Total budget", usd(c.total_budget_usd)], ["Remaining budget", usd(c.remaining_budget_usd)],
    ["Minimum payout", usd(c.min_payout_usd)], ["Max reward / submission", usd(c.max_reward_per_submission_usd)],
    ["Expires", c.expires_at ? utc(c.expires_at) : "—"], ["AI-generated allowed", c.allows_ai_generated === null ? "Not stated" : c.allows_ai_generated ? "Yes" : "No"],
    ["Source permission", <Badge key="p" tone={c.source_permission === "explicit" ? "green" : c.source_permission === "none" ? "red" : "yellow"}>{c.source_permission}</Badge>],
    ["Permission evidence", c.source_permission_evidence || "—"], ["Required hashtags", c.required_hashtags.join(" ") || "—"],
    ["Required disclosure", c.required_disclosure || "—"], ["Required branding", c.required_branding || "—"],
    ["Content requirements", c.content_requirements || "—"], ["Eligibility restrictions", c.eligibility_restrictions || "—"],
    ["Submission instructions", c.submission_instructions || "—"], ["Import method", c.import_method], ["Terms last verified", <When key="v" iso={c.last_verified_at} />],
  ];
  const statusIcon = (s: string) => (s === "pass" ? <CheckCircle2 size={14} className="text-accent" /> : s === "fail" ? <CircleX size={14} className="text-err" /> : s === "review" ? <ShieldQuestion size={14} className="text-warn" /> : <CircleAlert size={14} className="text-warn" />);

  return (
    <div>
      <Link href="/radar" className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft size={12} /> Campaign Radar</Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">{c.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusBadge status={c.status} /> <span>{STATUS_HELP[c.status]}</span>
          </div>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-start gap-2">
            <ActivateButton c={c} humanApproved={humanApproved} disabled={!!busy} />
            {c.status === "ACTIVE" && <Button variant="warn" disabled={!!busy} onClick={() => act("pause", post("status", { status: "PAUSED" }), "Campaign paused")}><Pause size={14} /> Pause</Button>}
            {c.status !== "REJECTED" && <Button variant="danger" disabled={!!busy} onClick={() => confirm("Reject this campaign? Production will stop.") && act("reject", post("status", { status: "REJECTED" }), "Campaign rejected")}><XCircle size={14} /> Reject</Button>}
          </div>
        )}
      </div>

      {msg && <p role="status" className={cn("mb-3 whitespace-pre-line rounded-lg border p-2 text-xs", msg.ok ? "border-accent/40 bg-accent/10 text-accent" : "border-err/40 bg-err/10 text-err")}>{msg.text}</p>}
      {pendingApprovalId && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-2 border-warn/50 p-3 text-sm">
          <span className="text-warn">Lex flagged open compliance questions. A human decision is required before activation.</span>
          <Link href="/approvals"><Button size="sm" variant="warn">Open approval</Button></Link>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Terms" sub="As recorded from the official campaign page. External text is untrusted data."
              action={canEdit && (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" disabled={!!busy} onClick={() => act("verify", post("verify"), "Recorded: official terms re-checked")}>I re-checked the official terms</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(!editing)}><Pencil size={13} /> Edit</Button>
                </div>
              )} />
            {editing ? (
              <div className="p-4">
                {["ACTIVE", "APPROVED"].includes(c.status) && <p className="mb-3 rounded-lg border border-warn/40 bg-warn/10 p-2 text-xs text-warn">Editing terms of an {c.status} campaign moves it to {c.status === "ACTIVE" ? "PAUSED" : "UNDER REVIEW"} until it is re-qualified and re-checked for compliance.</p>}
                <CampaignForm initial={c} showTerms={false} submitLabel="Save & re-run checks" busy={busy === "edit"} onSubmit={(p) => act("edit", () => api(`/api/campaigns/${c.id}`, { method: "PATCH", json: p }), "Saved — checks re-queued")} />
              </div>
            ) : (
              <dl className="grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-2">
                {terms.map(([k, v]) => (
                  <div key={k} className="min-w-0"><dt className="text-[10px] font-semibold uppercase tracking-wider text-muted">{k}</dt><dd className="whitespace-pre-wrap break-words">{v}</dd></div>
                ))}
              </dl>
            )}
            {c.terms_text && !editing && (
              <details className="border-t border-line px-4 py-3 text-xs">
                <summary className="cursor-pointer text-muted">Pasted official terms ({num(c.terms_text.length)} chars)</summary>
                <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 text-muted">{c.terms_text}</pre>
              </details>
            )}
          </Card>

          <Card>
            <CardHeader title="Extracted rules" sub="Each rule keeps its evidence." />
            {rules.length === 0 ? <p className="p-4 text-sm text-muted">No rules recorded.</p> : (
              <ul className="divide-y divide-line/50 text-sm">
                {rules.map((r) => (
                  <li key={r.id} className="px-4 py-2"><Badge tone="blue">{r.rule_type}</Badge> <span className="ml-1">{r.value}</span><div className="mt-0.5 text-xs text-muted">Evidence: {r.evidence || "—"}</div></li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Authorized sources" sub="Source videos with recorded rights evidence." action={c.status === "ACTIVE" && <Link href="/studio"><Button size="sm">Upload in Studio</Button></Link>} />
            {sources.length === 0 ? <div className="p-4"><Empty title="No sources yet">{c.status === "ACTIVE" ? "Upload an authorized source video in Production Studio." : "Activate the campaign before importing sources."}</Empty></div> : (
              <ul className="divide-y divide-line/50 text-sm">
                {sources.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <Link href={`/studio/source/${s.id}`} className="min-w-0 truncate hover:text-accent">{s.original_filename}</Link>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted"><span className="num">{secs(s.duration_s)}</span><Badge tone={statusTone(s.status)}>{s.status}</Badge></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={<>Financial qualification <Label kind="prediction" /></>} sub={q ? <>Penny · {q.basis === "org_history" ? "based on your measured history" : "conservative prior (no history yet)"} · <When iso={q.computed_at} /></> : "Penny has not run yet"} />
            {q ? (
              <div className="p-4 text-sm">
                <div className="flex items-end justify-between"><span className="text-muted">Profitability score</span><span className="num text-2xl font-semibold text-accent">{q.profitability_score}</span></div>
                <dl className="num mt-3 space-y-1 text-xs">
                  {([
                    ["Est. eligible views / clip", num(q.est_eligible_views_per_clip)], ["Approval probability", pct(q.approval_probability)],
                    ["Gross reward / clip", usd(q.gross_reward_per_clip_usd)], ["Expected reward / clip", usd(q.expected_reward_per_clip_usd)],
                    ["Production cost / clip", usd(q.production_cost_per_clip_usd, 4)], ["Expected net / clip", usd(q.expected_net_per_clip_usd)],
                    ["Budget exhaustion risk", q.budget_exhaustion_risk], ["Payout uncertainty", q.payout_uncertainty],
                    ["Clips to reach min. payout", q.min_payout_reachable_with_clips ?? "—"],
                  ] as [string, React.ReactNode][]).map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}
                </dl>
                <div className="mt-3 space-y-1">
                  {Object.entries(q.components).map(([k, v]) => (
                    <div key={k} className="text-[11px]">
                      <div className="flex justify-between text-muted"><span>{k}</span><span className="num">{Math.round(v * 100)}% × weight {WEIGHT_MAX[k] ?? "?"}</span></div>
                      <div className="h-1 rounded bg-line/60"><div className="h-1 rounded bg-accent-2" style={{ width: `${Math.max(0, Math.min(100, v * 100))}%` }} /></div>
                    </div>
                  ))}
                </div>
                {q.notes.length > 0 && <ul className="mt-3 list-disc space-y-0.5 pl-4 text-[11px] text-muted">{q.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
              </div>
            ) : <p className="p-4 text-xs text-muted">Queued. Run a cycle from the Command Center, or wait for the worker.</p>}
          </Card>

          <Card>
            <CardHeader title="Compliance" sub={comp ? <>Lex · <When iso={comp.evaluated_at} /></> : "Lex has not run yet"} action={comp && <Badge tone={complianceTone(comp.result)}>{comp.result}</Badge>} />
            {comp ? (
              <div className="p-4 text-sm">
                <ul className="space-y-2">
                  {comp.findings.map((f, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-0.5 shrink-0">{statusIcon(f.status)}</span>
                      <div className="min-w-0"><div className="text-xs font-semibold">{f.check} <span className="font-normal text-muted">· {f.status}</span></div><div className="text-xs text-muted">{f.detail}</div>{f.evidence && <div className="mt-0.5 truncate text-[10px] text-muted/80">“{f.evidence}”</div>}</div>
                    </li>
                  ))}
                </ul>
                {comp.open_questions.length > 0 && (
                  <div className="mt-3 rounded-lg border border-warn/40 bg-warn/10 p-2 text-xs text-warn">
                    <div className="font-semibold">Open questions (human review)</div>
                    <ul className="mt-1 list-disc pl-4">{comp.open_questions.map((o, i) => <li key={i}>{o}</li>)}</ul>
                    {humanApproved && <div className="mt-1 text-accent">A signed human compliance approval exists.</div>}
                  </div>
                )}
              </div>
            ) : <p className="p-4 text-xs text-muted">Queued.</p>}
          </Card>

          <Card>
            <CardHeader title="Check tasks" action={canEdit && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("recheck", post("recheck"), "Checks re-queued")}><RefreshCw size={13} /> Re-run checks</Button>} />
            <ul className="divide-y divide-line/50 text-xs">
              {checks.length === 0 && <li className="p-3 text-muted">None.</li>}
              {checks.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 px-4 py-2">
                  <span className="num">{t.type}</span>
                  <span className="text-right"><Badge tone={statusTone(t.status)}>{t.status}</Badge>{t.error && <div className="mt-0.5 text-[10px] text-err">{t.error}</div>}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
