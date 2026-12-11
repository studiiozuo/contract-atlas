"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileText } from "lucide-react";
import { api, errText } from "../api";
import { Button } from "../ui";

export function TranscriptUpload({ assetId, prominent }: { assetId: string; prominent: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(prominent);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5_000_000) return setMsg({ ok: false, text: "Transcript file is larger than 5 MB." });
    setBusy(true);
    setMsg(null);
    try {
      const content = await file.text();
      const r = await api<{ task_status: string | null }>(`/api/sources/${assetId}/transcript`, { method: "POST", json: { content, filename: file.name } });
      setMsg({ ok: true, text: `Transcript attached${r.task_status ? ` — transcription task was ${r.task_status.replace("_", " ")} and has been re-queued` : ""}. Press “Run cycle” to process.` });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }
  if (!open) return <button className="mt-3 text-xs text-accent-2" onClick={() => setOpen(true)}>Replace with an uploaded transcript…</button>;
  return (
    <div className="mt-3 rounded-lg border border-dashed border-line p-3">
      <p className="text-xs text-muted">Upload an SRT, VTT or plain-text transcript (plain text needs the probe duration). Text is used verbatim — never invented.</p>
      <label className="mt-2 inline-flex cursor-pointer">
        <input type="file" accept=".srt,.vtt,.txt,text/plain,text/vtt" className="sr-only" onChange={onFile} disabled={busy} aria-label="Transcript file" />
        <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-xs hover:border-accent-2/60"><FileText size={14} /> {busy ? "Uploading…" : "Choose transcript file"}</span>
      </label>
      {msg && <p role="status" className={`mt-2 whitespace-pre-line text-xs ${msg.ok ? "text-accent" : "text-err"}`}>{msg.text}</p>}
      {!prominent && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setOpen(false)}>Cancel</Button>}
    </div>
  );
}
