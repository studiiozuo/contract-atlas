"use client";
import { CheckCircle2, Download, FileText, Film, Package, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FranchisePicker, FranchiseTitle, NoFranchises, useFranchiseSelection } from "@/components/FranchisePicker";
import { Btn, Card, ErrorNote, Field, inputCls, Loading, Page, StoryLink, Table, Tag } from "@/components/ui";
import { API_BASE, api, useApi } from "@/lib/api";
import type { FranchiseDetail } from "@/lib/types";

function List({ items }: { items: unknown }) {
  if (!Array.isArray(items) || !items.length) return <span className="text-ink-3">—</span>;
  return (
    <ul className="list-disc space-y-0.5 pl-4">
      {items.map((x, i) => <li key={i}>{typeof x === "string" ? x : typeof x === "object" && x && "name" in x ? `${(x as { name: string }).name}: ${(x as { description?: string }).description ?? ""}` : JSON.stringify(x)}</li>)}
    </ul>
  );
}

export default function Seasons() {
  const { list, fid, select } = useFranchiseSelection();
  const fr = useApi<FranchiseDetail>(fid ? `/api/franchises/${fid}` : null);
  const [eps, setEps] = useState(18);
  const [platform, setPlatform] = useState("generic");
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const brief = list.data?.items.find((f) => f.id === fid);
  const d = fr.data;
  const b = (d?.bible ?? {}) as Record<string, unknown>;
  const vi = (b.visual_identity ?? {}) as Record<string, unknown>;

  return (
    <Page
      title="Season Builder"
      subtitle="Franchise bible, season arcs and 90-second vertical episodes. Every franchise traces back to an approved, research-cleared story."
      actions={list.data?.items.length ? <FranchisePicker items={list.data.items} fid={fid} select={select} /> : null}
    >
      <ErrorNote error={list.error || fr.error} />
      {list.loading && !list.data ? <Loading /> : !list.data?.items.length ? <NoFranchises /> : !d ? <Loading /> : (
        <div className="grid gap-3 xl:grid-cols-[1fr_400px]">
          <div className="flex min-w-0 flex-col gap-3">
            <Card title={<FranchiseTitle f={brief} />} actions={<StoryLink id={d.story.id} title={`Source: ${d.story.title}`} />}>
              <p className="text-[14px] font-medium">{String(b.logline ?? d.concept ?? "")}</p>
              <p className="mt-1 text-[13px] text-ink-2">{String(b.adaptation_concept ?? "")}</p>
              <div className="mt-3 grid gap-3 text-[12px] md:grid-cols-3">
                <div><div className="mb-1 text-ink-3">Audience</div>{String(b.target_audience ?? d.target_audience ?? "")}</div>
                <div><div className="mb-1 text-ink-3">Tone</div>{String(b.tone ?? "")}</div>
                <div><div className="mb-1 text-ink-3">Production difficulty</div>{String(b.production_difficulty ?? "")}</div>
                <div><div className="mb-1 text-ink-3">Themes</div><List items={b.themes} /></div>
                <div><div className="mb-1 text-ink-3">From the public-domain source</div><List items={b.from_source} /></div>
                <div><div className="mb-1 text-ink-3">Original additions (ownable)</div><List items={b.original_additions} /></div>
                <div><div className="mb-1 text-ink-3">World rules</div><List items={b.world_rules} /></div>
                <div><div className="mb-1 text-ink-3">Locations</div><List items={b.locations} /></div>
                <div><div className="mb-1 text-ink-3">Season arcs</div><List items={b.season_arcs} /></div>
                <div><div className="mb-1 text-ink-3">Spin-offs</div><List items={b.spinoffs} /></div>
                <div><div className="mb-1 text-ink-3">Animation style options</div><List items={b.animation_style_options} /></div>
                <div><div className="mb-1 text-ink-3">Sponsorship categories</div><List items={b.sponsorship_categories} /></div>
              </div>
              {Boolean(b.audience_analysis || b.competitor_analysis) && (
                <div className="mt-3 grid gap-3 text-[12px] text-ink-2 md:grid-cols-2">
                  <div><div className="mb-1 text-ink-3">Audience analysis (assessed)</div>{String(b.audience_analysis ?? "")}</div>
                  <div><div className="mb-1 text-ink-3">Competitor analysis (assessed)</div>{String(b.competitor_analysis ?? "")}</div>
                </div>
              )}
            </Card>

            {d.seasons.length === 0 ? (
              <Card title="No season yet">
                <p className="text-[13px] text-ink-2">Generate a season outline (15–20 episodes of 90 seconds).</p>
              </Card>
            ) : d.seasons.map((se) => (
              <Card
                key={se.id}
                title={<span>Season {se.number}: {se.title} <Tag>{se.status}</Tag> <Tag>{se.aspect}</Tag></span>}
                pad={false}
                actions={
                  <Btn size="sm" variant="primary" icon={<CheckCircle2 size={13} />} disabled={se.status === "production_approved"}
                    title="Human production approval: required before any episode can move into animation"
                    onClick={async () => { await api.post(`/api/seasons/${se.id}/production-approval`, { reason: "Approved in Season Builder" }); fr.reload(); }}
                    success="Season approved for production">
                    Approve for production
                  </Btn>
                }
              >
                <p className="px-4 pt-3 text-[13px] text-ink-2">{se.synopsis}</p>
                <Table>
                  <thead><tr><th>#</th><th>Episode</th><th>Status</th><th>Length</th><th>Script</th><th>Prompts</th><th className="text-right">Actions</th></tr></thead>
                  <tbody>
                    {se.episodes.map((e) => (
                      <tr key={e.id}>
                        <td className="tabular text-ink-2">{e.number}</td>
                        <td className="max-w-[380px]"><Link href={`/episode/${e.id}`} className="font-medium hover:text-radar hover:underline">{e.title}</Link><div className="text-[11px] text-ink-3">{e.logline}</div></td>
                        <td><Tag tone={e.status.includes("approved") || e.status === "qc_passed" ? "radar" : undefined}>{e.status}</Tag></td>
                        <td className="tabular">{e.duration_sec}s</td>
                        <td>{e.has_script ? <Tag tone="radar">{e.generated_by}</Tag> : <span className="text-ink-3">—</span>}</td>
                        <td className="text-[11px] text-ink-2">{e.platforms.join(", ") || "—"}</td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <Btn size="sm" variant="ghost" icon={<FileText size={13} />} onClick={() => api.post(`/api/episodes/${e.id}/actions/script`)} success={`Script queued for E${e.number}`}>{e.has_script ? "Rewrite" : "Script"}</Btn>
                            <Btn size="sm" variant="ghost" icon={<Wand2 size={13} />} disabled={!e.has_script} title={e.has_script ? undefined : "Script the episode first"} onClick={() => api.post(`/api/episodes/${e.id}/actions/prompts`, { platform })} success={`${platform} prompts queued`}>Prompts</Btn>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <div className="flex flex-wrap gap-2 border-t border-line px-4 py-2">
                  <Btn size="sm" icon={<FileText size={13} />}
                    onClick={async () => { for (const e of se.episodes.filter((x) => !x.has_script)) await api.post(`/api/episodes/${e.id}/actions/script`); }}
                    success="Scripts queued for every unscripted episode">
                    Script all unscripted
                  </Btn>
                  <Btn size="sm" icon={<Wand2 size={13} />}
                    onClick={async () => { for (const e of se.episodes.filter((x) => x.has_script)) await api.post(`/api/episodes/${e.id}/actions/prompts`, { platform }); }}
                    success={`${platform} prompts queued for scripted episodes`}>
                    Prompts for all scripted ({platform})
                  </Btn>
                </div>
              </Card>
            ))}
          </div>

          <div className="flex flex-col gap-3">
            <Card title="Build">
              <div className="space-y-3">
                <Field label="Episodes in next season (15–20)">
                  <input type="number" min={15} max={20} value={eps} onChange={(e) => setEps(Number(e.target.value))} className={inputCls} />
                </Field>
                <Btn icon={<Film size={14} />} onClick={() => api.post(`/api/franchises/${d.id}/actions/season`, { episodes: eps })} success="Season outline queued for the Screenwriter">Generate season outline</Btn>
                <Field label="Prompt platform">
                  <select value={platform} onChange={(e) => setPlatform(e.target.value)} className={inputCls}>
                    <option value="generic">Generic (copy-ready)</option>
                    <option value="openart">OpenArt (export only)</option>
                    <option value="higgsfield">Higgsfield (export / manual MCP)</option>
                  </select>
                </Field>
                <Btn icon={<Sparkles size={14} />} onClick={() => api.post(`/api/franchises/${d.id}/actions/characters`)} success="Character designs queued">Regenerate characters</Btn>
                <div className="border-t border-line pt-3">
                  <Btn variant="primary" icon={<Package size={14} />}
                    onClick={async () => { const r = await api.post<{ download: string; bytes: number }>(`/api/franchises/${d.id}/actions/export`); setExportUrl(API_BASE + r.download); return r; }}
                    success={(r) => `Package built (${Math.round((r as { bytes: number }).bytes / 1024)} KB)`}>
                    Export production package
                  </Btn>
                  {exportUrl && <a href={exportUrl} className="mt-2 flex items-center gap-1.5 text-[12px] text-radar hover:underline"><Download size={13} /> Download ZIP</a>}
                  <p className="mt-2 text-[11px] text-ink-3">ZIP with bible, characters, scripts, per-platform prompts and the copyright report. No video is generated here: render with your own tool, then attach results in Production Queue.</p>
                </div>
              </div>
            </Card>
            <Card title="Visual identity">
              <div className="space-y-2 text-[12px]">
                <div><span className="text-ink-3">Style </span>{String(vi.style ?? "—")}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-ink-3">Palette</span>
                  {Array.isArray(vi.palette) && (vi.palette as string[]).map((c) => (
                    <span key={c} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5">
                      {/^#[0-9a-f]{3,8}$/i.test(c) && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />}{c}
                    </span>
                  ))}
                </div>
                <div><span className="text-ink-3">Line & texture </span>{String(vi.line_and_texture ?? "—")}</div>
                <div><span className="text-ink-3">Lighting </span>{String(vi.lighting ?? "—")}</div>
                <div><span className="text-ink-3">Keywords </span>{Array.isArray(vi.reference_keywords) ? (vi.reference_keywords as string[]).join(", ") : "—"}</div>
              </div>
            </Card>
            <Card title={`Characters (${d.characters.length})`} actions={<Link href={`/characters?f=${d.id}`} className="text-[12px] text-radar">Character Lab →</Link>}>
              <ul className="space-y-1.5 text-[12px]">
                {d.characters.map((c) => <li key={c.id} className="flex justify-between gap-2"><span><b>{c.name}</b> <span className="text-ink-3">{c.role}</span></span><Tag tone={c.approval_status === "approved" ? "radar" : undefined}>{c.approval_status}</Tag></li>)}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </Page>
  );
}
