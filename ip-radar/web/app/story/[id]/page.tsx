"use client";
import {
  BookOpen, Check, Clapperboard, Download, ExternalLink, Eye, FileSearch, Film, Lock, RefreshCw, Scale, Send, Sparkles, TrendingUp, Users, X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import {
  Btn, Card, DemoTag, Disclaimer, ErrorNote, Field, inputCls, Loading, Page, Pre, ScoreBar, StatusBadge, Table, Tabs, Tag,
} from "@/components/ui";
import { API_BASE, api, fmtMoney, fmtNum, fmtYear, timeAgo, useApi } from "@/lib/api";
import type { Dimension, Story, Task } from "@/lib/types";

type Check = { factor: string; status: string; result: string; detail: string };
type Profile = {
  story: Story;
  copyright: {
    finding: null | {
      id: number; jurisdiction: string; status: string; confidence: string; summary: string; as_of: string; determined_by: string;
      human_reviewed: boolean; checks: Check[]; territories: Record<string, string>; expires_note: string | null; rule_version: string;
    };
    other_jurisdictions: Record<string, { status: string; confidence: string; as_of: string }>;
    disclaimer: string;
    history: { id: number; jurisdiction: string; status: string; confidence: string; determined_by: string; human_reviewed: boolean; created_at: string }[];
  };
  score: null | { total: number; dimensions: Dimension[]; provisional: boolean; eligible: boolean; ineligible_reason: string | null; research_date: string };
  evidence: { id: number; kind: string; claim: string; value: string | null; source: string; url: string | null; confidence: string; retrieved_at: string }[];
  source_documents: { id: number; url: string; fmt: string; chars: number; excerpt: string; terms: string; fetched_at: string }[];
  franchise: null | { id: number; name: string; status: string; generated_by: string; is_demo: boolean; characters: number; seasons: { id: number; number: number; title: string; episodes: number; status: string }[] };
  tasks: Task[];
  approvals: { id: number; gate: string; decision: string; reason: string | null; by: string; at: string }[];
  financial: { episodes: number; complexity_multiplier: number; direct_cost_per_season: number; labor_hours_per_season: number; client_equivalent_value: number; note: string };
  references: { name: string; url: string }[];
  gates: { can_approve: boolean; production_unlocked: boolean };
};

const TERR: Record<string, string> = { clear: "GREEN", unclear: "YELLOW", protected: "RED", restricted: "RED" };

export default function StoryProfile() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<Profile>(`/api/stories/${id}`);
  const [tab, setTab] = useState<"copyright" | "score" | "evidence" | "source" | "activity">("copyright");
  const [reason, setReason] = useState("");
  const [ov, setOv] = useState({ status: "YELLOW", reason: "", evidence_url: "" });
  const [pd, setPd] = useState({ year: "", note: "", source_url: "" });

  if (loading && !data) return <Page title="Loading…"><Loading /></Page>;
  if (error && !data) return <Page title="Story"><ErrorNote error={error} /></Page>;
  if (!data) return null;
  const s = data.story;
  const f = data.copyright.finding;
  const act = (a: string, body: object = {}) => async () => {
    const r = await api.post(`/api/stories/${s.id}/actions/${a}`, body);
    reload();
    return r;
  };
  const locked = !data.gates.production_unlocked;
  const lockTip = locked
    ? s.copyright_status !== "GREEN"
      ? `Locked: copyright status is ${s.copyright_status}. Production requires GREEN research plus your approval.`
      : "Locked: approve this IP first (human approval gate)."
    : undefined;

  return (
    <Page
      title={s.title}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <span>{s.author ?? "Unknown author"}{s.author_birth || s.author_death ? ` (${fmtYear(s.author_birth)}–${fmtYear(s.author_death)})` : ""}</span>
          <span>· first published {fmtYear(s.pub_year)}{s.pub_year_source ? ` (${s.pub_year_source})` : ""}</span>
          {s.is_demo && <DemoTag />}
        </span>
      }
      actions={
        <>
          <a href={`${API_BASE}/api/stories/${s.id}/copyright-report.md`} className="inline-flex items-center gap-1.5 rounded-lg border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] hover:border-ink-3">
            <Download size={14} /> Copyright report (.md)
          </a>
          <a href={`${API_BASE}/api/stories/${s.id}/copyright-report.html`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] hover:border-ink-3">
            <ExternalLink size={14} /> Printable report
          </a>
        </>
      }
    >
      <div className="grid gap-3 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Card>
            <div className="flex gap-4">
              {s.cover_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.cover_url} alt="" className="h-40 w-28 shrink-0 rounded-md border border-line object-cover" />
              ) : (
                <div className="flex h-40 w-28 shrink-0 items-center justify-center rounded-md border border-line bg-bg text-ink-3"><BookOpen size={22} /></div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={s.copyright_status} confidence={s.copyright_confidence} />
                  <ScoreBar value={s.overall_score} provisional={s.score_provisional} />
                  <Tag tone={s.approval_state === "approved" ? "radar" : s.approval_state === "rejected" ? "warn" : undefined}>approval: {s.approval_state}</Tag>
                  <Tag>stage: {s.pipeline_stage.replaceAll("_", " ").toLowerCase()}</Tag>
                  {s.watchlist && <Tag tone="radar">watchlist</Tag>}
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{s.synopsis || "No synopsis in the source records."}</p>
                {s.synopsis_source && <p className="mt-1 text-[11px] text-ink-3">Synopsis: {s.synopsis_source}</p>}
                {s.cover_note && <p className="mt-1 text-[11px] text-ink-3">Cover: {s.cover_note}</p>}
                <div className="mt-2 flex flex-wrap gap-1">
                  {s.categories.map((c) => <Tag key={c} tone="radar">{c}</Tag>)}
                  {s.audiences.map((c) => <Tag key={c}>{c}</Tag>)}
                </div>
              </div>
            </div>
          </Card>

          <Card title="Decisions & actions">
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Reason (recorded with your decision)">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional for approve; recommended for reject" className={inputCls + " w-80"} />
                </Field>
                <Btn variant="primary" icon={<Check size={14} />} disabled={!data.gates.can_approve} title={data.gates.can_approve ? "Approve this IP for franchise development" : "Only GREEN (research-cleared) stories can be approved. A high score cannot override copyright."}
                  onClick={act("approve", { reason })} success="Approved for franchise development">Approve</Btn>
                <Btn variant="danger" icon={<X size={14} />} onClick={act("reject", { reason })} success="Rejected">Reject</Btn>
                <Btn icon={<FileSearch size={14} />} onClick={act("request_research", { reason })} success="More research requested">Request more research</Btn>
                <Btn icon={<Eye size={14} />} onClick={act("watchlist")}>{s.watchlist ? "Unwatch" : "Watchlist"}</Btn>
                <Btn icon={<Send size={14} />} onClick={act("submit_for_approval", { reason })} success="Submitted to the approval queue">Submit for approval</Btn>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <Btn size="sm" icon={<Scale size={13} />} onClick={act("research")} success="Copyright research queued">Re-run copyright research</Btn>
                <Btn size="sm" icon={<Scale size={13} />} onClick={act("research_all_jurisdictions")} success={(r) => `${(r as { queued: number }).queued} jurisdiction checks queued`}>All jurisdictions</Btn>
                <Btn size="sm" icon={<TrendingUp size={13} />} onClick={act("analyze_demand")} success="Demand analysis queued">Analyze demand</Btn>
                <Btn size="sm" icon={<RefreshCw size={13} />} onClick={act("score")} success="Re-scoring queued">Re-score</Btn>
                <Btn size="sm" icon={<BookOpen size={13} />} onClick={act("fetch_source")} success="Source text fetch queued">Fetch source text</Btn>
              </div>
              <div className="border-t border-line pt-3">
                <div className="mb-2 flex items-center gap-2 text-[12px] text-ink-2">
                  {locked ? <Lock size={13} className="text-warn" /> : <Check size={13} className="text-radar" />}
                  {locked ? lockTip : "Production actions unlocked (GREEN + approved). Generation uses templates unless you enable the LLM in Settings."}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" icon={<Sparkles size={13} />} disabled={locked} title={lockTip} onClick={act("generate_franchise_bible")} success="Franchise bible queued">Franchise bible</Btn>
                  <Btn size="sm" icon={<Users size={13} />} disabled={locked || !data.franchise} title={lockTip ?? (!data.franchise ? "Generate the franchise bible first" : undefined)} onClick={act("generate_character_designs")} success="Character designs queued">Character designs</Btn>
                  <Btn size="sm" icon={<Film size={13} />} disabled={locked || !data.franchise} title={lockTip} onClick={act("generate_season_outline")} success="Season outline queued">Season outline</Btn>
                  <Btn size="sm" icon={<Film size={13} />} disabled={locked || !data.franchise?.seasons.length} title={lockTip} onClick={act("generate_pilot_episode")} success="Pilot script queued">Pilot episode</Btn>
                  <Btn size="sm" icon={<Clapperboard size={13} />} disabled={locked || !data.franchise?.seasons.length} title={lockTip} onClick={act("send_to_production")} success="Season submitted for production approval">Send to production review</Btn>
                </div>
              </div>
            </div>
          </Card>

          <Card pad={false} title={
            <Tabs value={tab} onChange={setTab} options={[
              { value: "copyright", label: "Copyright research" }, { value: "score", label: "Score breakdown" },
              { value: "evidence", label: `Evidence (${data.evidence.length})` }, { value: "source", label: "Editions & source" },
              { value: "activity", label: "Tasks & approvals" },
            ]} />
          }>
            <div className="p-4">
              {tab === "copyright" && (
                <div className="space-y-4">
                  <Disclaimer text={data.copyright.disclaimer} />
                  {!f ? <p className="text-sm text-ink-2">Not researched yet.</p> : (
                    <>
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-2">
                          <StatusBadge status={f.status} confidence={f.confidence} /> {f.jurisdiction} · as of {f.as_of} · {f.determined_by}
                          {f.human_reviewed && <Tag tone="warn">human override</Tag>} · rules v{f.rule_version}
                        </div>
                        <p className="mt-2 text-[13px] leading-relaxed">{f.summary}</p>
                        {f.expires_note && <p className="mt-1 text-[12px] text-ink-2">{f.expires_note}</p>}
                      </div>
                      <Table>
                        <thead><tr><th>Check</th><th>Status</th><th>Detail</th></tr></thead>
                        <tbody>
                          {f.checks.map((c, i) => (
                            <tr key={i}>
                              <td className="font-medium">{c.factor}<div className="text-[11px] font-normal text-ink-3">{c.result !== c.status ? c.result : ""}</div></td>
                              <td>{c.status === "INFO" ? <Tag>INFO</Tag> : <StatusBadge status={c.status} compact />}</td>
                              <td className="text-[12px] text-ink-2">{c.detail}</td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                      {Object.keys(f.territories ?? {}).length > 0 && (
                        <div>
                          <h3 className="mb-2 text-[12px] font-medium text-ink-2">Territory estimates (rule-of-thumb; each needs its own research)</h3>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(f.territories).map(([k, v]) => (
                              <div key={k} className="flex items-center gap-1.5 rounded-md border border-line bg-bg px-2 py-1 text-[12px]">
                                <span className="font-medium">{k}</span><StatusBadge status={TERR[v] ?? "GREY"} compact /><span className="text-ink-2">{v}</span>
                                {data.copyright.other_jurisdictions[k] && <span className="ml-1 text-[10px] text-radar">researched</span>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-lg border border-line bg-bg p-3">
                      <h3 className="mb-2 text-[12px] font-medium">Manual status override</h3>
                      <div className="space-y-2">
                        <select value={ov.status} onChange={(e) => setOv({ ...ov, status: e.target.value })} className={inputCls + " w-full"}>
                          {["GREEN", "YELLOW", "RED", "GREY"].map((x) => <option key={x}>{x}</option>)}
                        </select>
                        <input value={ov.reason} onChange={(e) => setOv({ ...ov, reason: e.target.value })} placeholder="Reason (required, 15+ characters)" className={inputCls + " w-full"} />
                        <input value={ov.evidence_url} onChange={(e) => setOv({ ...ov, evidence_url: e.target.value })} placeholder="Evidence URL (renewal record, counsel memo…)" className={inputCls + " w-full"} />
                        <Btn size="sm" disabled={ov.reason.trim().length < 15} onClick={async () => { await api.post(`/api/stories/${s.id}/copyright-override`, { ...ov, evidence_url: ov.evidence_url || null }); setOv({ ...ov, reason: "" }); reload(); }} success="Override recorded with your reason">
                          Record override
                        </Btn>
                      </div>
                    </div>
                    <div className="rounded-lg border border-line bg-bg p-3">
                      <h3 className="mb-2 text-[12px] font-medium">Correct first-publication year</h3>
                      <div className="space-y-2">
                        <input value={pd.year} onChange={(e) => setPd({ ...pd, year: e.target.value })} placeholder="Year (negative for BCE)" type="number" className={inputCls + " w-full"} />
                        <input value={pd.note} onChange={(e) => setPd({ ...pd, note: e.target.value })} placeholder="How you verified it" className={inputCls + " w-full"} />
                        <input value={pd.source_url} onChange={(e) => setPd({ ...pd, source_url: e.target.value })} placeholder="Source URL" className={inputCls + " w-full"} />
                        <Btn size="sm" disabled={!pd.year || pd.note.length < 5} onClick={async () => { await api.post(`/api/stories/${s.id}/publication-date`, { year: Number(pd.year), note: pd.note, source_url: pd.source_url || null }); reload(); }} success="Date recorded; copyright re-analysed">
                          Save & re-analyse
                        </Btn>
                      </div>
                    </div>
                  </div>
                  {data.copyright.history.length > 1 && (
                    <div>
                      <h3 className="mb-1 text-[12px] font-medium text-ink-2">Finding history</h3>
                      <ul className="space-y-1 text-[12px] text-ink-2">
                        {data.copyright.history.map((h) => (
                          <li key={h.id}>{timeAgo(h.created_at)} · {h.jurisdiction} <StatusBadge status={h.status} compact /> {h.confidence} · {h.determined_by}{h.human_reviewed ? " (human)" : ""}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {tab === "score" && (
                !data.score ? <p className="text-sm text-ink-2">Not scored yet.</p> : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3 text-[13px]">
                      <span className="text-2xl font-semibold tabular">{data.score.total.toFixed(1)}</span><span className="text-ink-2">/ 100</span>
                      {data.score.provisional && <Tag tone="warn">provisional: measured evidence missing</Tag>}
                      {!data.score.eligible && <Tag tone="warn">not eligible: {data.score.ineligible_reason}</Tag>}
                      <span className="text-ink-3">researched {data.score.research_date.slice(0, 10)}</span>
                    </div>
                    <p className="text-[12px] text-ink-3">
                      Basis: <b className="text-ink-2">measured</b> = values retrieved from a named source; <b className="text-ink-2">derived</b> = computed from research findings;
                      <b className="text-ink-2"> assessed</b> = genre-level judgement, not data. The score never overrides copyright: non-GREEN stories are ineligible however high they score.
                    </p>
                    {data.score.dimensions.map((d) => (
                      <div key={d.key} className="rounded-lg border border-line bg-bg p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{d.label}</span>
                            <Tag tone={d.basis === "measured" ? "radar" : d.basis === "derived" ? undefined : "warn"}>{d.basis}</Tag>
                            <span className="text-[11px] text-ink-3">confidence {d.confidence}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-2">
                              <div className="h-full rounded-full bg-radar" style={{ width: `${d.fraction * 100}%` }} />
                            </div>
                            <span className="tabular text-[13px]">{d.points.toFixed(1)} / {d.weight}</span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[12px] text-ink-2">{d.rationale}</p>
                        {d.evidence.length > 0 && (
                          <ul className="mt-1 list-disc pl-5 text-[11px] text-ink-3">
                            {d.evidence.map((e, i) => <li key={i}>{typeof e === "string" ? e : `${e.claim ?? ""} ${e.source ? `(${e.source})` : ""}`}</li>)}
                          </ul>
                        )}
                        {d.missing.length > 0 && <p className="mt-1 text-[11px] text-warn">Missing: {d.missing.join("; ")}</p>}
                        {d.risks.length > 0 && <p className="mt-1 text-[11px] text-[#ff9a9a]">Risks: {d.risks.join("; ")}</p>}
                      </div>
                    ))}
                  </div>
                )
              )}

              {tab === "evidence" && (
                <Table>
                  <thead><tr><th>Kind</th><th>Claim</th><th>Source</th><th>Confidence</th><th>Retrieved</th></tr></thead>
                  <tbody>
                    {data.evidence.map((e) => (
                      <tr key={e.id}>
                        <td className="text-[12px] text-ink-2">{e.kind}</td>
                        <td className="text-[12px]">{e.claim}</td>
                        <td className="text-[12px]">{e.url ? <a href={e.url} target="_blank" rel="noreferrer" className="text-radar hover:underline">{e.source}</a> : e.source}</td>
                        <td className="text-[12px]">{e.confidence}</td>
                        <td className="text-[12px] text-ink-3">{e.retrieved_at.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}

              {tab === "source" && (
                <div className="space-y-4">
                  <Table>
                    <thead><tr><th>Edition</th><th>Source</th><th>Translators</th><th>Illustrators</th><th>Rights flag</th></tr></thead>
                    <tbody>
                      {s.editions?.map((e) => (
                        <tr key={e.id}>
                          <td className="text-[12px]"><a href={e.url} target="_blank" rel="noreferrer" className="text-radar hover:underline">{e.title}</a><div className="text-ink-3">{e.source_id}</div></td>
                          <td className="text-[12px]">{e.source}</td>
                          <td className="text-[12px]">{e.translators.join(", ") || "—"}</td>
                          <td className="text-[12px]">{e.illustrators.join(", ") || "—"}</td>
                          <td className="text-[12px] text-ink-2">{String(e.flags?.gutenberg_rights ?? e.flags?.rights ?? "—")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                  {data.source_documents.length === 0 ? <p className="text-[12px] text-ink-2">No source text fetched yet. Use “Fetch source text”.</p> : data.source_documents.map((d) => (
                    <div key={d.id}>
                      <div className="mb-1 text-[12px] text-ink-2">{fmtNum(d.chars)} characters from <a href={d.url} className="text-radar" target="_blank" rel="noreferrer">{d.url}</a> · {d.terms}</div>
                      <Pre>{d.excerpt}</Pre>
                    </div>
                  ))}
                  <div>
                    <h3 className="mb-1 text-[12px] font-medium text-ink-2">Subjects (catalog)</h3>
                    <div className="flex flex-wrap gap-1">{s.subjects.map((x) => <Tag key={x}>{x}</Tag>)}</div>
                  </div>
                </div>
              )}

              {tab === "activity" && (
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-[12px] font-medium text-ink-2">Agent tasks</h3>
                    <ul className="space-y-1 text-[12px]">
                      {data.tasks.map((t) => (
                        <li key={t.id} className="flex justify-between gap-2 border-b border-line pb-1">
                          <span>#{t.id} {t.agent} · {t.type}</span>
                          <span className={t.status === "failed" || t.status === "blocked" ? "text-[#ff9a9a]" : "text-ink-2"} title={t.error ?? ""}>{t.status} · {timeAgo(t.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-2 text-[12px] font-medium text-ink-2">Approvals & overrides</h3>
                    <ul className="space-y-1 text-[12px]">
                      {data.approvals.length === 0 && <li className="text-ink-3">None yet.</li>}
                      {data.approvals.map((a) => (
                        <li key={a.id} className="border-b border-line pb-1">{a.gate}: <b>{a.decision}</b> by {a.by} · {timeAgo(a.at)}{a.reason && <div className="text-ink-3">{a.reason}</div>}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-3">
          <Card title="Franchise">
            {data.franchise ? (
              <div className="space-y-2 text-[13px]">
                <div className="flex items-center gap-2 font-medium">{data.franchise.name} {data.franchise.is_demo && <DemoTag />}</div>
                <div className="text-[12px] text-ink-2">{data.franchise.characters} characters · {data.franchise.seasons.length} season(s) · generated by {data.franchise.generated_by}</div>
                {data.franchise.seasons.map((se) => <div key={se.id} className="text-[12px]">S{se.number}: {se.title} · {se.episodes} eps · {se.status}</div>)}
                <Link href={`/seasons?f=${data.franchise.id}`} className="inline-block text-[12px] text-radar hover:underline">Open in Season Builder →</Link>
              </div>
            ) : <p className="text-[12px] text-ink-2">No franchise yet. {locked ? "Production actions unlock after GREEN research and your approval." : "Generate the franchise bible to start."}</p>}
          </Card>
          <Card title="Production economics (from your assumptions)">
            <dl className="grid grid-cols-2 gap-y-1.5 text-[12px]">
              <dt className="text-ink-2">Episodes / season</dt><dd className="tabular text-right">{data.financial.episodes}</dd>
              <dt className="text-ink-2">Complexity multiplier</dt><dd className="tabular text-right">×{data.financial.complexity_multiplier}</dd>
              <dt className="text-ink-2">Direct cost / season</dt><dd className="tabular text-right">{fmtMoney(data.financial.direct_cost_per_season)}</dd>
              <dt className="text-ink-2">Labor hours / season</dt><dd className="tabular text-right">{data.financial.labor_hours_per_season}</dd>
              <dt className="text-ink-2">Client-rate equivalent</dt><dd className="tabular text-right">{fmtMoney(data.financial.client_equivalent_value)}</dd>
            </dl>
            <p className="mt-2 text-[11px] text-ink-3">{data.financial.note}</p>
          </Card>
          <Card title="Measured signals">
            {Object.keys(s.metrics ?? {}).filter((k) => !k.startsWith("_")).length === 0 ? <p className="text-[12px] text-ink-2">None yet. Run “Analyze demand”.</p> : (
              <ul className="space-y-1.5 text-[12px]">
                {Object.entries(s.metrics).filter(([k]) => !k.startsWith("_")).map(([k, m]) => (
                  <li key={k} className="flex justify-between gap-2">
                    <span className="text-ink-2">{k.replaceAll("_", " ")}</span>
                    <span className="tabular text-right">{fmtNum(m.value)} <span className="text-ink-3">· {m.source}{m.retrieved_at ? `, ${m.retrieved_at.slice(0, 10)}` : ""}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="References">
            <ul className="space-y-1 text-[12px]">
              {data.references.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer" className="text-radar hover:underline">{r.name}</a></li>)}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  );
}
