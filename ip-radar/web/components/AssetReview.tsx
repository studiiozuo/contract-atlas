"use client";
import { Check, Copy, PencilLine, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { useEvents } from "@/lib/events";
import type { Asset } from "@/lib/types";
import { Btn, inputCls, Tag } from "./ui";

/** Visual approval: approve / reject / request revision / regenerate. Approve & reject are recorded as human decisions. */
export function AssetReview({ a, onChange, label }: { a: Asset; onChange: () => void; label?: string }) {
  const [url, setUrl] = useState(a.url ?? "");
  const [note, setNote] = useState("");
  const { toast } = useEvents();
  const review = (decision: string) => async () => {
    await api.post(`/api/assets/${a.id}/review`, { decision, reason: note || null, url: url || null });
    setNote("");
    onChange();
  };
  const isImg = !!a.url && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(a.url);
  const isVid = !!a.url && /\.(mp4|webm|mov)(\?|$)/i.test(a.url);
  return (
    <div className="rounded-lg border border-line bg-bg p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="font-medium">{label ?? `${a.kind} #${a.id}`} <span className="text-ink-3">v{a.version} · {a.platform}</span></span>
        <Tag tone={a.status === "approved" ? "radar" : a.status === "rejected" || a.status === "revise" ? "warn" : undefined}>{a.status}</Tag>
      </div>
      {isImg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.url!} alt={label ?? a.kind} className="mb-2 max-h-56 rounded border border-line" />
      )}
      {isVid && <video src={a.url!} controls className="mb-2 max-h-72 rounded border border-line" />}
      {a.prompt && (
        <div className="relative">
          <pre className="max-h-40 overflow-auto rounded border border-line bg-surface p-2 pr-8 font-mono text-[11px] whitespace-pre-wrap text-ink-2">{a.prompt}</pre>
          <button
            className="absolute top-1.5 right-1.5 text-ink-3 hover:text-ink" title="Copy prompt"
            onClick={async () => { await navigator.clipboard.writeText(a.prompt!); toast("ok", "Prompt copied"); }}
          >
            <Copy size={13} />
          </button>
        </div>
      )}
      {a.notes && <p className="mt-1 text-[11px] whitespace-pre-line text-ink-3">{a.notes}</p>}
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Result URL (image/video you rendered)" className={inputCls} />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Review note" className={inputCls} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Btn size="sm" variant="primary" icon={<Check size={13} />} onClick={review("approved")} success="Approved">Approve</Btn>
        <Btn size="sm" icon={<PencilLine size={13} />} onClick={review("revise")} success="Revision requested">Revise</Btn>
        <Btn size="sm" variant="danger" icon={<X size={13} />} onClick={review("rejected")} success="Rejected">Reject</Btn>
        <Btn size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={async () => { await api.post(`/api/assets/${a.id}/regenerate`); onChange(); }} success="Regeneration queued">Regenerate</Btn>
      </div>
    </div>
  );
}
