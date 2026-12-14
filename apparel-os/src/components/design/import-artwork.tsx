"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { Button, Field, Input, Modal, Notice, Select } from "../ui";

/** Import externally produced artwork (e.g. a Higgsfield graphic) as a new design version. */
export function ArtworkImportModal({ open, onOpenChange, designId }: { open: boolean; onOpenChange: (v: boolean) => void; designId: string }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("higgsfield");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const fd = new FormData();
    fd.set("source", source);
    fd.set("text", text);
    if (file) fd.set("file", file);
    else fd.set("url", url);
    try {
      const r = await api<{ number: number; note: string }>(`/api/designs/${designId}/artwork`, { form: fd });
      toast.success(`Imported as v${r.number} — ${r.note}. Quality control is running.`);
      onOpenChange(false);
      setFile(null);
      setUrl("");
      void qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Import artwork as a new version" description="The file becomes a new version (nothing is overwritten) and goes through QC, mockups and your approval." footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!url && !file} onClick={submit}>Import</Button></>}>
      <div className="space-y-3">
        <Notice tone="blue">Best results: transparent RGBA PNG at the garment print size (e.g. 4500×5400 px). JPEG/WebP and colour-profile conversion need the imaging service (IMAGING_SERVICE_URL). Only import artwork you own or are licensed to sell.</Notice>
        <Field label="Source"><Select value={source} onChange={(e) => setSource(e.target.value)}><option value="higgsfield">Higgsfield (generated in an operator session)</option><option value="illustrator">Illustrator / designer file</option><option value="upload">Other (owned asset)</option></Select></Field>
        <Field label="Text on the garment" hint="Used for the IP screen and spelling check — enter every word printed on the design."><Input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Mountain Coffee Club 1987" /></Field>
        <Field label="Public https URL"><Input placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} disabled={!!file} /></Field>
        <Field label="or upload a file"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
      </div>
    </Modal>
  );
}
