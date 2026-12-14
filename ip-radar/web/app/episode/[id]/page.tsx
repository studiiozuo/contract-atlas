"use client";
import { Copy, FileText, Wand2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AssetReview } from "@/components/AssetReview";
import { Btn, Card, ErrorNote, Field, inputCls, Loading, Page, Tabs, Tag } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { useEvents } from "@/lib/events";
import type { Asset } from "@/lib/types";

type Scene = { scene: number; start_sec: number; end_sec: number; location: string; shot: string; camera: string; action: string; sound: string; lines: { speaker: string; line: string }[] };
type Prompt = { scene: number; duration_sec: number; aspect: string; platform: string; prompt: string; negative_prompt: string; dialogue_for_voice: string[]; sound: string; character_refs: string[]; how_to_use: string };
type Ep = {
  id: number; number: number; title: string; logline: string; status: string; duration_sec: number; generated_by: string;
  beats: Record<string, string> | null; script: Scene[] | null; prompts: Record<string, Prompt[]> | null; thumbnail_prompt: string | null;
  caption: string | null; season: { id: number; number: number; title: string; franchise_id: number }; assets: Asset[];
};

const NEXT: Record<string, string[]> = {
  outline: [], scripted: [], prompted: [], production_approved: ["in_production"], in_production: ["rendered"],
  rendered: ["qc_passed", "rejected"], qc_passed: ["distribution_approved", "rejected"], distribution_approved: [], rejected: [],
};

export default function Episode() {
  const { id } = useParams<{ id: string }>();
  const { data: e, error, loading, reload } = useApi<Ep>(`/api/episodes/${id}`);
  const [plat, setPlat] = useState<string>("");
  const [genPlat, setGenPlat] = useState("generic");
  const [reason, setReason] = useState("");
  const { toast } = useEvents();
  if (loading && !e) return <Page title="Episode"><Loading /></Page>;
  if (!e) return <Page title="Episode"><ErrorNote error={error} /></Page>;
  const plats = Object.keys(e.prompts ?? {});
  const cur = plat || plats[0] || "";

  return (
    <Page
      title={`E${e.number}: ${e.title}`}
      subtitle={<span><Link href={`/seasons?f=${e.season.franchise_id}`} className="text-radar hover:underline">Season {e.season.number}: {e.season.title}</Link> · {e.logline}</span>}
      actions={<><Tag>{e.status}</Tag><Tag>{e.duration_sec}s · 9:16</Tag><Tag>{e.generated_by}</Tag></>}
    >
      <ErrorNote error={error} />
      <div className="grid gap-3 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Card title="Script" actions={<Btn size="sm" icon={<FileText size={13} />} onClick={() => api.post(`/api/episodes/${e.id}/actions/script`)} success="Script queued">{e.script ? "Rewrite" : "Write script"}</Btn>}>
            {e.beats && (
              <div className="mb-3 grid gap-2 text-[12px] md:grid-cols-4">
                {Object.entries(e.beats).map(([k, v]) => <div key={k} className="rounded border border-line bg-bg p-2"><div className="mb-0.5 text-[10px] uppercase tracking-wider text-ink-3">{k.replaceAll("_", " ")}</div>{v}</div>)}
              </div>
            )}
            {!e.script ? <p className="text-[13px] text-ink-2">Not scripted yet.</p> : (
              <ol className="space-y-2">
                {e.script.map((s) => (
                  <li key={s.scene} className="rounded-lg border border-line bg-bg p-3 text-[13px]">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-2">
                      <span className="font-semibold text-ink">Scene {s.scene}</span><span className="tabular">{s.start_sec}–{s.end_sec}s</span>
                      <Tag>{s.location}</Tag><Tag>{s.shot}</Tag><Tag>{s.camera}</Tag>
                    </div>
                    <p className="mt-1.5">{s.action}</p>
                    {s.lines.map((l, i) => <p key={i} className="mt-1 pl-3"><b className="text-radar">{l.speaker}:</b> {l.line}</p>)}
                    <p className="mt-1 text-[11px] text-ink-3">Sound: {s.sound}</p>
                  </li>
                ))}
              </ol>
            )}
            {(e.caption || e.thumbnail_prompt) && (
              <div className="mt-3 grid gap-2 text-[12px] md:grid-cols-2">
                <div><div className="text-ink-3">Caption</div>{e.caption}</div>
                <div><div className="text-ink-3">Thumbnail prompt</div>{e.thumbnail_prompt}</div>
              </div>
            )}
          </Card>
          <Card
            title="Animation prompts"
            actions={plats.length > 0 && <Tabs value={cur} onChange={setPlat} options={plats.map((p) => ({ value: p, label: p }))} />}
          >
            {!cur ? <p className="text-[13px] text-ink-2">No prompts yet. Generate them from the panel on the right after the script exists.</p> : (
              <div className="space-y-2">
                <p className="text-[12px] text-ink-2">{e.prompts![cur][0]?.how_to_use}</p>
                {e.prompts![cur].map((p) => (
                  <div key={p.scene} className="rounded-lg border border-line bg-bg p-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-ink-2">
                      <span>Scene {p.scene} · {p.duration_sec}s · {p.aspect}</span>
                      <button className="flex items-center gap-1 hover:text-ink" onClick={async () => { await navigator.clipboard.writeText(p.prompt); toast("ok", "Prompt copied"); }}><Copy size={12} /> Copy</button>
                    </div>
                    <p className="font-mono text-[11.5px] leading-relaxed">{p.prompt}</p>
                    <p className="mt-1 text-[11px] text-ink-3">Negative: {p.negative_prompt}</p>
                    {p.dialogue_for_voice.length > 0 && <p className="mt-1 text-[11px] text-ink-2">Voice: {p.dialogue_for_voice.join(" / ")}</p>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-3">
          <Card title="Generate prompts">
            <div className="flex items-end gap-2">
              <Field label="Platform">
                <select value={genPlat} onChange={(x) => setGenPlat(x.target.value)} className={inputCls}>
                  <option value="generic">Generic</option><option value="openart">OpenArt</option><option value="higgsfield">Higgsfield</option>
                </select>
              </Field>
              <Btn icon={<Wand2 size={14} />} disabled={!e.script} onClick={() => api.post(`/api/episodes/${e.id}/actions/prompts`, { platform: genPlat })} success="Prompts queued">Generate</Btn>
            </div>
            <p className="mt-2 text-[11px] text-ink-3">Prompts are text for you to run. This app does not call paid video generators.</p>
          </Card>
          <Card title="Production status">
            <div className="space-y-2">
              <div className="text-[12px] text-ink-2">Current: <b className="text-ink">{e.status}</b></div>
              {e.status === "scripted" || e.status === "prompted" ? (
                <p className="text-[12px] text-warn">Awaiting human production approval of the whole season (Season Builder).</p>
              ) : null}
              <input value={reason} onChange={(x) => setReason(x.target.value)} placeholder="Note (recorded)" className={inputCls + " w-full"} />
              <div className="flex flex-wrap gap-1.5">
                {(NEXT[e.status] ?? []).map((s) => (
                  <Btn key={s} size="sm" variant={s === "rejected" ? "danger" : "primary"} onClick={async () => { await api.post(`/api/episodes/${e.id}/actions/status`, { status: s, reason: reason || null }); reload(); }} success={`Episode → ${s}`}>
                    Mark {s.replaceAll("_", " ")}
                  </Btn>
                ))}
              </div>
              <p className="text-[11px] text-ink-3">Gates: production approval → in production → rendered → QC (human) → distribution approval (human). Nothing is ever published automatically.</p>
            </div>
          </Card>
          <Card title={`Storyboard assets (${e.assets.length})`}>
            <div className="space-y-2">
              {e.assets.length === 0 && <p className="text-[12px] text-ink-2">Generating prompts creates one review card per scene.</p>}
              {e.assets.map((a) => <AssetReview key={a.id} a={a} onChange={reload} label={`${a.platform} · ${a.notes?.split("\n")[0] ?? a.kind}`} />)}
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
