"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Scissors, Wand2 } from "lucide-react";
import { secs } from "@/lib/format";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, Field, Input, Label } from "../ui";

interface Cand { id: string; start_s: number; end_s: number; score: number; score_breakdown: Record<string, unknown>; transcript_excerpt: string; suggested_title: string; suggested_caption: string; suggested_hashtags: string[]; editing_notes: string; analyzer: string; status: string }

export function Candidates({ candidates }: { candidates: Cand[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function create(id: string, render: boolean) {
    setBusy(id + render);
    setErr(null);
    try {
      const r = await api<{ project: { id: string } }>("/api/clips", { method: "POST", json: { candidate_id: id, auto_render: render } });
      router.push(`/studio/${r.project.id}`);
    } catch (e) {
      setErr(errText(e));
      setBusy(null);
    }
  }
  return (
    <div className="space-y-3">
      {err && <p role="alert" className="whitespace-pre-line rounded-lg border border-err/40 bg-err/10 p-2 text-xs text-err">{err}</p>}
      {candidates.map((c) => (
        <Card key={c.id} className="p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold">{c.suggested_title || "Untitled moment"}</div>
              <div className="num text-[11px] text-muted">{secs(c.start_s)} – {secs(c.end_s)} · {(c.end_s - c.start_s).toFixed(1)}s · {c.analyzer}</div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="num text-xl font-semibold text-accent">{Math.round(c.score)}</span>
              <Label kind="prediction" />
              {c.status !== "proposed" && <Badge tone="blue">{c.status}</Badge>}
            </div>
          </div>
          <blockquote className="mt-2 border-l-2 border-line pl-3 text-sm text-fg/90">“{c.transcript_excerpt}”</blockquote>
          <details className="mt-2 text-xs text-muted">
            <summary className="cursor-pointer select-none">Score breakdown, caption &amp; notes</summary>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 sm:grid-cols-3">
              {Object.entries(c.score_breakdown).filter(([, v]) => typeof v === "number").map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2"><span>{k.replace(/_/g, " ")}</span><span className="num text-fg">{(v as number).toFixed(2)}</span></div>
              ))}
            </div>
            {c.suggested_caption && <p className="mt-2 whitespace-pre-line text-fg/80">{c.suggested_caption}</p>}
            {c.suggested_hashtags.length > 0 && <p className="mt-1 text-accent-2">{c.suggested_hashtags.join(" ")}</p>}
            {c.editing_notes && <p className="mt-1">{c.editing_notes}</p>}
          </details>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" disabled={!!busy} onClick={() => create(c.id, false)}><Scissors size={13} /> Create clip</Button>
            <Button size="sm" variant="primary" disabled={!!busy} onClick={() => create(c.id, true)}><Wand2 size={13} /> Create + render</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ManualClip({ assetId, duration, disabled }: { assetId: string; duration: number; disabled: boolean }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const start = Number(f.get("start_s"));
    const end = Number(f.get("end_s"));
    if (!(end > start)) return setErr("End must be after start.");
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ project: { id: string } }>("/api/clips", { method: "POST", json: { source_asset_id: assetId, title: String(f.get("title")), start_s: start, end_s: end } });
      router.push(`/studio/${r.project.id}`);
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader title="Manual clip" sub={disabled ? "Available once the transcript is complete (captions come from it)." : "Pick your own range (seconds)."} />
      <form onSubmit={submit} className="grid grid-cols-2 gap-2 p-4">
        <Field label="Title" className="col-span-2"><Input name="title" required maxLength={200} disabled={disabled} /></Field>
        <Field label="Start (s)"><Input name="start_s" type="number" min={0} max={duration || undefined} step="0.1" required disabled={disabled} /></Field>
        <Field label="End (s)"><Input name="end_s" type="number" min={0} max={duration || undefined} step="0.1" required disabled={disabled} /></Field>
        {err && <p role="alert" className="col-span-2 whitespace-pre-line text-xs text-err">{err}</p>}
        <Button className="col-span-2" disabled={disabled || busy}>Create clip</Button>
      </form>
    </Card>
  );
}
