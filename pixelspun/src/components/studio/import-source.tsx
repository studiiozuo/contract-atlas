"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button, Card, CardHeader, Field, Input, Select, Textarea } from "../ui";

const RIGHTS = [
  { v: "campaign_provided", l: "Provided by the campaign for clipping" },
  { v: "own_content", l: "Our own original content" },
  { v: "licensed", l: "Licensed (written license)" },
  { v: "public_domain", l: "Public domain" },
];

export function ImportSource({ campaigns }: { campaigns: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(null);
    setOk(null);
    const f = new FormData(e.currentTarget);
    const file = fileRef.current?.files?.[0];
    if (!file) return setErr("Choose a video file.");
    const meta = {
      campaign_id: String(f.get("campaign_id")), title: String(f.get("title") || file.name).slice(0, 300), source_url: String(f.get("source_url") || "") || null,
      rights_basis: String(f.get("rights_basis")), authorization_evidence: String(f.get("authorization_evidence") ?? ""), filename: file.name, attest: f.get("attest") === "on",
    };
    if (meta.authorization_evidence.trim().length < 10) return setErr("Describe the authorization evidence (at least 10 characters).");
    if (!meta.attest) return setErr("You must attest that you are authorized to use this source.");
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", "/api/sources/upload");
    xhr.setRequestHeader("X-Source-Meta", encodeURIComponent(JSON.stringify(meta)));
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgress(ev.loaded / ev.total);
    xhr.onload = () => {
      setProgress(null);
      let data: { error?: string; message?: string; details?: unknown; asset?: { id: string } } = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* non-JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.asset) {
        setOk("Uploaded. Iris will probe it, transcribe it and Vee will find viral moments.");
        router.push(`/studio/source/${data.asset.id}`);
        return;
      }
      const label = xhr.status === 409 ? "Blocked" : xhr.status === 415 ? "Unsupported file" : xhr.status === 413 ? "Too large / storage limit" : `Error ${xhr.status}`;
      const details = Array.isArray(data.details) ? "\n" + data.details.map((d) => (typeof d === "string" ? d : (d as { message?: string }).message)).join("\n") : "";
      setErr(`${label}: ${data.message ?? xhr.statusText}${details}`);
    };
    xhr.onerror = () => { setProgress(null); setErr("Network error during upload."); };
    setProgress(0);
    xhr.send(file);
  }

  return (
    <Card>
      <CardHeader title="Import source video" sub="Only footage you are authorized to clip. Uploads are attested and audited." action={<Button size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}><Upload size={14} /> {open ? "Close" : "Import"}</Button>} />
      {open && (
        campaigns.length === 0 ? (
          <p className="p-4 text-sm text-muted">No ACTIVE campaign. Sources can only be imported into a campaign that passed qualification and compliance — <Link className="text-accent-2" href="/radar">activate one in Campaign Radar</Link>.</p>
        ) : (
          <form onSubmit={submit} className="grid gap-3 p-4 md:grid-cols-2">
            <Field label="Campaign (ACTIVE only)"><Select name="campaign_id" required>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Title"><Input name="title" maxLength={300} placeholder="Defaults to the file name" /></Field>
            <Field label="Source URL (optional)"><Input name="source_url" type="url" maxLength={2000} placeholder="Where the campaign provides the footage" /></Field>
            <Field label="Rights basis"><Select name="rights_basis" required>{RIGHTS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</Select></Field>
            <Field label="Authorization evidence" hint="Quote the campaign term, license reference or URL granting permission." className="md:col-span-2">
              <Textarea name="authorization_evidence" required minLength={10} maxLength={5000} rows={2} />
            </Field>
            <Field label="Video file (MP4, MOV, M4V, MKV, WEBM)" className="md:col-span-2">
              <input ref={fileRef} type="file" accept=".mp4,.mov,.m4v,.mkv,.webm,video/*" required className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-panel-2 file:px-3 file:py-2 file:text-fg" />
            </Field>
            <label className="flex items-start gap-2 text-xs text-muted md:col-span-2">
              <input type="checkbox" name="attest" className="mt-0.5" required />
              <span>I attest that I am authorized to use this footage for this campaign, and that it is not an unauthorized download, scraped from restricted access, or otherwise infringing.</span>
            </label>
            {progress !== null && (
              <div className="md:col-span-2" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-2 overflow-hidden rounded-full bg-line/60"><div className="h-full bg-accent-2 transition-all" style={{ width: `${progress * 100}%` }} /></div>
                <div className="num mt-1 text-[11px] text-muted">{Math.round(progress * 100)}%</div>
              </div>
            )}
            {err && <p role="alert" className="whitespace-pre-line rounded-lg border border-err/40 bg-err/10 p-2 text-xs text-err md:col-span-2">{err}</p>}
            {ok && <p role="status" className="text-xs text-accent md:col-span-2">{ok}</p>}
            <div className="md:col-span-2"><Button variant="primary" disabled={progress !== null}>{progress !== null ? "Uploading…" : "Upload & start pipeline"}</Button></div>
          </form>
        )
      )}
    </Card>
  );
}
