"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, MessageSquareWarning, Minus, Plus, Save, Trash2, Wand2, X } from "lucide-react";
import { secs } from "@/lib/format";
import { Ago } from "./ago";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Field, Input, Label, Select, statusTone, Textarea } from "../ui";

interface Caption { start: number; end: number; text: string; emphasis?: string[] }
interface Style { preset: "bold" | "karaoke" | "minimal" | "podcast" | "gaming"; font?: string; primary_color?: string; highlight_color?: string; font_size?: number; position?: "lower" | "middle" }
interface Crop { mode: "blur" | "center" | "face" | "manual"; x_center?: number; zoom?: number }
interface Project { id: string; title: string; start_s: number; end_s: number; captions: Caption[]; caption_style: Partial<Style>; crop: Crop; hook_text: string; cta_text: string; publish_caption: string; experiment_tag: string | null; variant: string | null; stage: string; viral_score: number | null; quality_score: number | null; revision_notes: string; production_cost_usd: number; updated_at: string; current_render_id: string | null; assigned_agent_key: string | null }
interface Asset { id: string; storage_key: string; duration_s: number | null; analysis: { scenes?: number[]; silences?: { start: number; end: number }[] } | null; original_filename: string }
interface Render { id: string; storage_key: string; thumbnail_key: string | null; duration_s: number; width: number; height: number; size_bytes: number; sha256: string; created_at: string }
interface Job { id: string; status: string; error: string | null; created_at: string; finished_at: string | null; ffmpeg_seconds: number | null; cost_usd: number }
interface Review { score: number; passed: boolean; issues: string[]; checks: Record<string, unknown>; created_at: string }
interface Approval { id: string; status: string; title: string; summary: string; decided_at: string | null; decision_note: string | null; created_at: string }
interface Task { id: string; task_type: string; status: string; error: string | null; created_at: string }
interface Data { project: Project; asset: Asset; campaign: { id: string; name: string; required_hashtags: string[]; required_disclosure: string } | null; candidate: { start_s: number; end_s: number } | null; current: Render | null; renders: Render[]; jobs: Job[]; review: Review | null; approvals: Approval[]; pending: Approval | null; tasks: Task[] }

const LOCKED = ["published", "submitted", "approved", "paid"];
const BUSY_STAGES = ["rendering", "quality_review"];
const media = (key: string) => `/api/media?key=${encodeURIComponent(key)}`;
const r1 = (n: number) => Math.round(n * 10) / 10;
// The editor remounts when server data changes (key=updated_at); carry the last result message across.
let flash: { ok: boolean; text: string; at: number } | null = null;
const takeFlash = () => { const f = flash && Date.now() - flash.at < 15_000 ? { ok: flash.ok, text: flash.text } : null; flash = null; return f; };

export function ClipEditor({ d, canEdit }: { d: Data; canEdit: boolean }) {
  const router = useRouter();
  const p = d.project;
  const locked = LOCKED.includes(p.stage) || !canEdit;
  const duration = d.asset.duration_s ?? Math.max(p.end_s + 10, 60);

  const [title, setTitle] = useState(p.title);
  const [start, setStart] = useState(p.start_s);
  const [end, setEnd] = useState(p.end_s);
  const [captions, setCaptions] = useState<Caption[]>(p.captions ?? []);
  const [capsDirty, setCapsDirty] = useState(false);
  const [style, setStyle] = useState<Style>({ preset: "bold", position: "lower", font_size: 72, primary_color: "#FFFFFF", highlight_color: "#39F5AC", ...p.caption_style } as Style);
  const [crop, setCrop] = useState<Crop>({ x_center: 0.5, zoom: 1, ...p.crop });
  const [hook, setHook] = useState(p.hook_text);
  const [cta, setCta] = useState(p.cta_text);
  const [caption, setCaption] = useState(p.publish_caption);
  const [tag, setTag] = useState(p.experiment_tag ?? "");
  const [variant, setVariant] = useState(p.variant ?? "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(takeFlash);
  const [note, setNote] = useState("");
  const [t, setT] = useState(p.start_s);
  const src = useRef<HTMLVideoElement>(null);

  const touch = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setDirty(true); };
  const pendingWork = BUSY_STAGES.includes(p.stage) || d.tasks.some((x) => ["queued", "running", "waiting_dependencies"].includes(x.status));

  // Poll while rendering / inspecting (server state drives the remount via key=updated_at).
  useEffect(() => {
    if (!pendingWork || dirty) return;
    const i = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(i);
  }, [pendingWork, dirty, router]);

  // Keep source playback inside the selected range.
  function onTime() {
    const v = src.current;
    if (!v) return;
    setT(v.currentTime);
    if (v.currentTime > end || v.currentTime < start - 0.25) {
      if (!v.paused && v.currentTime > end) v.pause();
      v.currentTime = start;
    }
  }
  function seek(sec: number) {
    const v = src.current;
    const x = Math.max(0, Math.min(duration, sec));
    if (v) v.currentTime = x;
    setT(x);
  }

  const win = useMemo(() => {
    const lo = Math.max(0, Math.min(start, d.candidate?.start_s ?? start) - 10);
    const hi = Math.min(duration, Math.max(end, d.candidate?.end_s ?? end) + 10);
    return { lo, hi, span: Math.max(1, hi - lo) };
  }, [start, end, d.candidate, duration]);
  const pos = (x: number) => `${((Math.max(win.lo, Math.min(win.hi, x)) - win.lo) / win.span) * 100}%`;

  async function run(label: string, fn: () => Promise<unknown>, ok: string, after?: () => void) {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      flash = { ok: true, text: ok, at: Date.now() };
      after?.();
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }
  function patchBody() {
    const body: Record<string, unknown> = {
      title, start_s: r1(start), end_s: r1(end), caption_style: style, crop: crop.mode === "manual" ? crop : { mode: crop.mode },
      hook_text: hook, cta_text: cta, publish_caption: caption, experiment_tag: tag || null, variant: variant || null,
    };
    if (capsDirty) body.captions = captions.filter((c) => c.text.trim()).map((c) => ({ start: r1(c.start), end: r1(c.end), text: c.text.slice(0, 300), ...(c.emphasis ? { emphasis: c.emphasis } : {}) }));
    return body;
  }
  const save = () => run("save", () => api(`/api/clips/${p.id}`, { method: "PATCH", json: patchBody() }), "Saved. Any pending approval for the previous version was expired — re-render to request a new one.", () => { setDirty(false); setCapsDirty(false); });
  const render = () => run("render", async () => {
    if (dirty) await api(`/api/clips/${p.id}`, { method: "PATCH", json: patchBody() });
    await api(`/api/clips/${p.id}/render`, { method: "POST" });
  }, "Render queued — Cut will render, then Qin inspects. This page updates automatically (use Run cycle if no worker is running).", () => { setDirty(false); setCapsDirty(false); });
  const decide = (decision: "approved" | "rejected" | "revision_requested") => {
    if (decision !== "approved" && !note.trim()) return setMsg({ ok: false, text: "Add a note explaining the rejection or requested revision." });
    run(decision, () => api(`/api/approvals/${d.pending!.id}`, { method: "POST", json: { decision, note } }), decision === "approved" ? "Approved and signed. Dax is preparing manual publishing packages (Distribution)." : decision === "rejected" ? "Rejected." : "Revision requested — clip returned to editing.");
  };
  const tick = () => run("tick", () => api("/api/workforce/tick", { method: "POST" }), "Ran one cycle");

  const setCap = (i: number, patch: Partial<Caption>) => { setCaptions((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c))); setCapsDirty(true); setDirty(true); };
  const scenes = d.asset.analysis?.scenes ?? [];
  const silences = d.asset.analysis?.silences ?? [];

  return (
    <div>
      <Link href="/studio" className="text-xs text-accent-2">← Production Studio</Link>
      <div className="mb-4 mt-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{p.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <Badge tone={statusTone(p.stage)}>{p.stage.replace(/_/g, " ")}</Badge>
            <span>{d.campaign?.name}</span>·<Link className="text-accent-2" href={`/studio/source/${d.asset.id}`}>{d.asset.original_filename}</Link>
            {p.viral_score !== null && <><Badge tone="violet" className="num">viral {Math.round(p.viral_score)}</Badge><Label kind="prediction" /></>}
            {p.quality_score !== null && <Badge tone={p.quality_score >= 80 ? "green" : "yellow"} className="num">QA {Math.round(p.quality_score)}</Badge>}
            <span className="num">cost ${p.production_cost_usd.toFixed(4)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!locked && <Button onClick={save} disabled={!!busy || !dirty}><Save size={15} /> Save</Button>}
          {!locked && <Button variant="primary" onClick={render} disabled={!!busy || pendingWork}><Wand2 size={15} /> {d.current ? "Re-render" : "Render"}</Button>}
          {d.current && <a href={`/api/clips/${p.id}/download`}><Button><Download size={15} /> Download</Button></a>}
          {pendingWork && <Button variant="ghost" onClick={tick} disabled={!!busy}>Run cycle</Button>}
        </div>
      </div>
      {locked && LOCKED.includes(p.stage) && <p className="mb-3 rounded-lg border border-line bg-panel p-2 text-xs text-muted">This clip is {p.stage}; the published version is locked. Create a new clip from the source to make changes.</p>}
      {dirty && !locked && <p className="mb-3 rounded-lg border border-warn/40 bg-warn/10 p-2 text-xs text-warn">Unsaved changes. Saving returns the clip to editing and expires any pending approval — approvals are bound to the exact rendered file and caption.</p>}
      {msg && <p role="status" className={cn("mb-3 whitespace-pre-line rounded-lg border p-2 text-xs", msg.ok ? "border-accent/40 bg-accent/10 text-accent" : "border-err/40 bg-err/10 text-err")}>{msg.text}</p>}
      {p.revision_notes && p.stage === "editing" && <div className="mb-3 rounded-lg border border-warn/40 bg-warn/10 p-3 text-xs text-warn"><b>Revision notes</b><p className="mt-1 whitespace-pre-line">{p.revision_notes}</p></div>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {/* source + timeline */}
          <Card>
            <CardHeader title="Source & range" sub={`Selected ${secs(start)} – ${secs(end)} (${(end - start).toFixed(1)}s). Playback stays inside the range.`} />
            <div className="p-3">
              <video ref={src} src={media(d.asset.storage_key)} controls playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black" onLoadedMetadata={() => seek(start)} onTimeUpdate={onTime} />
              <div className="relative mt-3 h-12 cursor-pointer select-none rounded-md border border-line bg-panel-2" role="slider" aria-label="Timeline" aria-valuemin={win.lo} aria-valuemax={win.hi} aria-valuenow={r1(t)} tabIndex={0}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(win.lo + ((e.clientX - r.left) / r.width) * win.span); }}
                onKeyDown={(e) => { if (e.key === "ArrowLeft") seek(t - 0.5); if (e.key === "ArrowRight") seek(t + 0.5); }}>
                {silences.filter((s) => s.end > win.lo && s.start < win.hi).map((s, i) => <div key={"s" + i} title={`silence ${secs(s.start)}–${secs(s.end)}`} className="absolute inset-y-0 bg-line/70" style={{ left: pos(s.start), width: `calc(${pos(s.end)} - ${pos(s.start)})` }} />)}
                {d.candidate && <div title="Candidate range" className="absolute inset-y-1 rounded border border-dashed border-violet-300/80" style={{ left: pos(d.candidate.start_s), width: `calc(${pos(d.candidate.end_s)} - ${pos(d.candidate.start_s)})` }} />}
                <div title="Selected range" className="absolute inset-y-2 rounded bg-accent/25 ring-1 ring-accent" style={{ left: pos(start), width: `calc(${pos(end)} - ${pos(start)})` }} />
                {scenes.filter((s) => s >= win.lo && s <= win.hi).map((s, i) => <div key={"c" + i} title={`scene cut ${secs(s)}`} className="absolute inset-y-0 w-0.5 bg-accent-2" style={{ left: pos(s) }} />)}
                <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-fg" style={{ left: pos(t) }} />
              </div>
              <div className="mt-1 flex flex-wrap justify-between gap-2 text-[10px] text-muted">
                <span className="num">{secs(win.lo)}</span>
                <span className="flex flex-wrap gap-3"><span><i className="mr-1 inline-block h-2 w-2 bg-accent/60" />selected</span><span><i className="mr-1 inline-block h-2 w-2 border border-dashed border-violet-300" />candidate</span><span><i className="mr-1 inline-block h-2 w-0.5 bg-accent-2" />scene cut</span><span><i className="mr-1 inline-block h-2 w-2 bg-line" />silence</span></span>
                <span className="num">{secs(win.hi)}</span>
              </div>
              {!locked && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {([["Start", start, setStart], ["End", end, setEnd]] as const).map(([label, val, set]) => (
                    <div key={label} className="rounded-lg border border-line p-2">
                      <div className="flex items-center justify-between text-xs"><span className="text-muted">{label}</span><span className="num">{secs(val)}</span></div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <Button size="sm" variant="ghost" aria-label={`${label} −0.5s`} onClick={() => touch(set)(Math.max(0, r1(val - 0.5)))}><Minus size={12} />0.5</Button>
                        <Input aria-label={`${label} seconds`} type="number" step="0.1" min={0} max={duration} value={r1(val)} onChange={(e) => touch(set)(Number(e.target.value))} className="h-8 w-24 py-0 text-xs" />
                        <Button size="sm" variant="ghost" aria-label={`${label} +0.5s`} onClick={() => touch(set)(Math.min(duration, r1(val + 0.5)))}><Plus size={12} />0.5</Button>
                        <Button size="sm" onClick={() => touch(set)(r1(t))}>= playhead</Button>
                      </div>
                    </div>
                  ))}
                  {end <= start && <p className="text-xs text-err sm:col-span-2">End must be after start.</p>}
                  {(start !== p.start_s || end !== p.end_s) && !capsDirty && <p className="text-[11px] text-muted sm:col-span-2">Captions will be re-derived from the transcript for the new range when you save.</p>}
                </div>
              )}
            </div>
          </Card>

          {/* captions */}
          <Card>
            <CardHeader title="Captions" sub="Absolute source times. Text must match what is said — never invent quotes." action={!locked && <Button size="sm" onClick={() => { setCaptions((c) => [...c, { start: r1(t), end: r1(Math.min(end, t + 2)), text: "" }].sort((a, b) => a.start - b.start)); setCapsDirty(true); setDirty(true); }}><Plus size={13} /> At playhead</Button>} />
            <ol className="max-h-96 space-y-1.5 overflow-y-auto p-3">
              {captions.length === 0 && <li className="text-xs text-muted">No captions (no transcript for this range).</li>}
              {captions.map((c, i) => (
                <li key={i} className="grid grid-cols-[72px_72px_1fr_auto] items-center gap-1.5">
                  <Input aria-label={`Caption ${i + 1} start`} type="number" step="0.1" value={c.start} disabled={locked} onChange={(e) => setCap(i, { start: Number(e.target.value) })} className="h-8 px-1.5 py-0 text-xs" />
                  <Input aria-label={`Caption ${i + 1} end`} type="number" step="0.1" value={c.end} disabled={locked} onChange={(e) => setCap(i, { end: Number(e.target.value) })} className="h-8 px-1.5 py-0 text-xs" />
                  <Input aria-label={`Caption ${i + 1} text`} value={c.text} maxLength={300} disabled={locked} onChange={(e) => setCap(i, { text: e.target.value })} onFocus={() => seek(c.start)} className={cn("h-8 py-0 text-xs", (c.start < start || c.end > end + 0.05) && "border-warn/60")} />
                  {!locked && <button aria-label={`Remove caption ${i + 1}`} className="p-1 text-muted hover:text-err" onClick={() => { setCaptions((cs) => cs.filter((_, j) => j !== i)); setCapsDirty(true); setDirty(true); }}><Trash2 size={13} /></button>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          {/* render preview */}
          <Card>
            <CardHeader title="Rendered clip" sub={d.current ? <>{d.current.width}×{d.current.height} · {d.current.duration_s.toFixed(1)}s · {(d.current.size_bytes / 1e6).toFixed(1)} MB · <Ago iso={d.current.created_at} /></> : "Not rendered yet"} />
            <div className="p-3">
              {d.current ? (
                <video key={d.current.id} src={media(d.current.storage_key)} poster={d.current.thumbnail_key ? media(d.current.thumbnail_key) : undefined} controls playsInline preload="metadata" className="mx-auto aspect-[9/16] max-h-[520px] rounded-lg bg-black" />
              ) : (
                <div className="grid aspect-[9/16] max-h-[420px] place-items-center rounded-lg border border-dashed border-line text-xs text-muted">{pendingWork ? "Rendering…" : "Press Render"}</div>
              )}
              {d.current && <p className="num mt-2 truncate text-[10px] text-muted" title={d.current.sha256}>sha256 {d.current.sha256.slice(0, 24)}…</p>}
            </div>
          </Card>

          {/* approval */}
          {d.pending && (
            <Card className="border-warn/50">
              <CardHeader title="Human approval required" sub={d.pending.summary} />
              <div className="space-y-2 p-3">
                <p className="text-xs text-muted">Approving signs this exact render + caption. Any later edit or re-render invalidates it. Publishing stays manual.</p>
                <Textarea aria-label="Decision note" rows={2} placeholder="Note (required to reject or request a revision)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} disabled={!canEdit} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" disabled={!!busy || !canEdit || dirty} onClick={() => decide("approved")}><Check size={15} /> Approve</Button>
                  <Button variant="warn" disabled={!!busy || !canEdit} onClick={() => decide("revision_requested")}><MessageSquareWarning size={15} /> Request revision</Button>
                  <Button variant="danger" disabled={!!busy || !canEdit} onClick={() => decide("rejected")}><X size={15} /> Reject</Button>
                </div>
                {dirty && <p className="text-[11px] text-warn">Save or discard your edits before approving.</p>}
              </div>
            </Card>
          )}
          {["ready_to_publish", "awaiting_approval"].includes(p.stage) && !d.pending && d.approvals[0]?.status === "approved" && (
            <Card className="p-3 text-sm">Approved <Ago iso={d.approvals[0].decided_at} />. <Link href="/distribution" className="text-accent-2">Open Distribution →</Link></Card>
          )}

          {/* quality */}
          <Card>
            <CardHeader title="Quality inspection" sub={d.review ? <>Qin · <Ago iso={d.review.created_at} /></> : "Runs automatically after each render"} />
            {d.review ? (
              <div className="p-3 text-sm">
                <div className="flex items-center gap-2"><span className="num text-2xl font-semibold">{Math.round(d.review.score)}</span><span className="text-muted">/100</span><Badge tone={d.review.passed ? "green" : "red"}>{d.review.passed ? "passed" : "failed"}</Badge></div>
                {d.review.issues.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-warn">{d.review.issues.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
                  {Object.entries(d.review.checks).filter(([, v]) => typeof v === "boolean").map(([k, v]) => (
                    <li key={k} className="flex items-center gap-1"><span className={v ? "text-accent" : "text-err"}>{v ? "✓" : "✗"}</span><span className="text-muted">{k.replace(/_/g, " ")}</span></li>
                  ))}
                </ul>
              </div>
            ) : <p className="p-3 text-xs text-muted">No inspection yet.</p>}
          </Card>

          {/* style */}
          <Card>
            <CardHeader title="Style, crop & copy" />
            <fieldset disabled={locked} className="grid grid-cols-2 gap-2 p-3">
              <Field label="Title" className="col-span-2"><Input value={title} maxLength={200} onChange={(e) => touch(setTitle)(e.target.value)} /></Field>
              <Field label="Caption preset"><Select value={style.preset} onChange={(e) => touch(setStyle)({ ...style, preset: e.target.value as Style["preset"] })}>{["bold", "karaoke", "minimal", "podcast", "gaming"].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <Field label="Position"><Select value={style.position ?? "lower"} onChange={(e) => touch(setStyle)({ ...style, position: e.target.value as "lower" | "middle" })}><option>lower</option><option>middle</option></Select></Field>
              <Field label="Text color"><Input type="color" value={style.primary_color ?? "#FFFFFF"} onChange={(e) => touch(setStyle)({ ...style, primary_color: e.target.value.toUpperCase() })} className="p-1" /></Field>
              <Field label="Highlight"><Input type="color" value={style.highlight_color ?? "#39F5AC"} onChange={(e) => touch(setStyle)({ ...style, highlight_color: e.target.value.toUpperCase() })} className="p-1" /></Field>
              <Field label={`Font size ${style.font_size ?? 72}`} className="col-span-2"><input type="range" min={24} max={140} value={style.font_size ?? 72} onChange={(e) => touch(setStyle)({ ...style, font_size: Number(e.target.value) })} className="w-full accent-[#39F5AC]" /></Field>
              <Field label="Crop (9:16)"><Select value={crop.mode} onChange={(e) => touch(setCrop)({ ...crop, mode: e.target.value as Crop["mode"] })}><option value="blur">blur background</option><option value="center">center crop</option><option value="face">face tracking</option><option value="manual">manual</option></Select></Field>
              {crop.mode === "manual" ? (
                <>
                  <Field label={`X center ${(crop.x_center ?? 0.5).toFixed(2)}`}><input type="range" min={0} max={1} step={0.01} value={crop.x_center ?? 0.5} onChange={(e) => touch(setCrop)({ ...crop, x_center: Number(e.target.value) })} className="w-full" /></Field>
                  <Field label={`Zoom ${(crop.zoom ?? 1).toFixed(2)}×`} className="col-span-2"><input type="range" min={1} max={3} step={0.05} value={crop.zoom ?? 1} onChange={(e) => touch(setCrop)({ ...crop, zoom: Number(e.target.value) })} className="w-full" /></Field>
                </>
              ) : <div />}
              <Field label="Hook text (opening)" className="col-span-2"><Input value={hook} maxLength={120} onChange={(e) => touch(setHook)(e.target.value)} /></Field>
              <Field label="CTA / branding (end)" className="col-span-2"><Input value={cta} maxLength={120} onChange={(e) => touch(setCta)(e.target.value)} /></Field>
              <Field label="Publish caption" hint={d.campaign ? `Must include: ${[d.campaign.required_disclosure, ...d.campaign.required_hashtags].filter(Boolean).join(" ") || "nothing specific"}` : undefined} className="col-span-2">
                <Textarea rows={4} value={caption} maxLength={2200} onChange={(e) => touch(setCaption)(e.target.value)} />
              </Field>
              <Field label="Experiment tag"><Input value={tag} maxLength={60} onChange={(e) => touch(setTag)(e.target.value)} placeholder="e.g. hook-test" /></Field>
              <Field label="Variant"><Input value={variant} maxLength={20} onChange={(e) => touch(setVariant)(e.target.value)} placeholder="A / B" /></Field>
            </fieldset>
          </Card>

          {/* history */}
          <Card>
            <CardHeader title="Render & task history" />
            <ul className="space-y-1.5 p-3 text-xs">
              {d.jobs.length === 0 && d.tasks.length === 0 && <li className="text-muted">Nothing yet.</li>}
              {d.jobs.map((j) => (
                <li key={j.id} className="rounded-md border border-line/50 p-1.5">
                  <div className="flex items-center justify-between"><span>render</span><Badge tone={statusTone(j.status)}>{j.status}</Badge></div>
                  <div className="num text-[10px] text-muted"><Ago iso={j.created_at} />{j.ffmpeg_seconds !== null && ` · ${j.ffmpeg_seconds.toFixed(1)}s ffmpeg`} · ${j.cost_usd.toFixed(4)}</div>
                  {j.error && <p className="mt-0.5 break-words text-err">{j.error}</p>}
                </li>
              ))}
              {d.tasks.filter((x) => x.status !== "succeeded").map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2"><span>{x.task_type}{x.error && <span className="block text-warn">{x.error}</span>}</span><Badge tone={statusTone(x.status)}>{x.status.replace(/_/g, " ")}</Badge></li>
              ))}
              {d.approvals.filter((a) => a.status !== "pending").map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2"><span>approval {a.decision_note && <span className="text-muted">— {a.decision_note}</span>}</span><Badge tone={statusTone(a.status)}>{a.status.replace(/_/g, " ")}</Badge></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
