"use client";
import { useState } from "react";
import { toast } from "sonner";
import { api, copyText, absUrl, useAction, useApi } from "@/lib/client";
import { Button, Modal, Select, Textarea, Badge, cn, Notice } from "../ui";
import type { DesignCardData } from "./types";
import type { Collection } from "@/lib/types";

export const REVISION_CHIPS = [
  "Make it more vintage",
  "Make it bolder",
  "Increase text size",
  "Change color to cream",
  "Make it less busy",
  "Add distressed texture",
  "Remove distressed texture",
  "Change the font",
  "Make it more premium",
  "Make it better for black shirts",
  "Make it better for white shirts",
  "Add back print",
  "Make it a left-chest print",
  "Change the main icon",
  "Create 3 variations",
];

type Target = Pick<DesignCardData, "id" | "name" | "status" | "ipStatus" | "currentVersionId" | "versionNumber" | "qualityScore" | "prompt" | "productId" | "collectionId"> & { version?: DesignCardData["version"] };

/** Shared design actions (gallery, drawer, preview workspace, detail page) with their confirmation dialogs. */
export function useDesignActions(opts: { token?: string; role?: string; onDecision?: (id: string, decision: string) => void } = {}) {
  const [dlg, setDlg] = useState<null | { kind: "approve" | "reject" | "revise" | "prompt" | "variations" | "collection" | "publish"; d: Target }>(null);
  const [text, setText] = useState("");
  const [num, setNum] = useState(3);
  const [override, setOverride] = useState(false);
  const [colId, setColId] = useState("");
  const collections = useApi<{ collections: Collection[] }>(dlg?.kind === "collection" ? "/api/collections" : null);

  const post = (id: string, body: Record<string, unknown>) =>
    opts.token
      ? api("/api/review", { body: { t: opts.token, designId: id, ...body } })
      : api(`/api/designs/${id}/action`, { body });

  const act = useAction(async (v: { id: string; body: Record<string, unknown>; label: string }) => post(v.id, v.body), {
    success: (_r, v) => v.label,
    onDone: (_r, v) => {
      setDlg(null);
      setText("");
      setOverride(false);
      opts.onDecision?.(v.id, String(v.body.action ?? v.body.decision));
    },
  });

  const open = (kind: NonNullable<typeof dlg>["kind"], d: Target) => {
    setText(kind === "prompt" ? d.prompt : "");
    setColId(d.collectionId ?? "");
    setDlg({ kind, d });
  };

  const copyPreview = (d: Target) => copyText(absUrl(`/designs/${d.id}/preview`), "Preview link copied (sign-in required to open)");
  const copyApproval = async (d: Target) => {
    try {
      const r = await api<{ url: string; expiresAt: string }>(`/api/designs/${d.id}/action`, { body: { action: "link", kind: "approve" } });
      await copyText(r.url, `Secure approval link copied — expires ${new Date(r.expiresAt).toLocaleString()}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  const download = (d: Target) => {
    if (!d.version?.downloadUrl) return toast.error("Artwork is not ready yet");
    window.location.href = d.version.downloadUrl;
  };
  const retry = (d: Target) => act.mutate({ id: d.id, body: { action: "retry" }, label: "Re-queued for generation" });

  const d = dlg?.d;
  const qc = d?.version?.qc;
  const mandatoryFail = qc?.checks.filter((c) => c.mandatory && !c.passed && c.id !== "ip") ?? [];
  const isRevise = dlg?.kind === "revise";
  const node = (
    <>
      <Modal
        open={dlg?.kind === "approve"}
        onOpenChange={(v) => !v && setDlg(null)}
        title={`Approve “${d?.name}”?`}
        description={`You are approving version ${d?.versionNumber ?? "—"} exactly as shown. The version is locked after approval; later changes create a new version that needs approval again.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="success" loading={act.isPending} disabled={mandatoryFail.length > 0 || (d?.ipStatus === "flagged" && !override)} onClick={() => d && act.mutate({ id: d.id, body: opts.token ? { decision: "approve", versionId: d.currentVersionId, confirm: true, note: text || undefined } : { action: "approve", versionId: d.currentVersionId, confirm: true, ipOverride: override, note: text || undefined }, label: `Approved “${d.name}”` })}>
              Approve version {d?.versionNumber}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge tone={qc?.passed ? "green" : "red"}>QC {qc?.score ?? "—"}/100</Badge>
            <Badge tone={d?.ipStatus === "clear" ? "green" : d?.ipStatus === "flagged" ? "red" : "amber"}>IP {d?.ipStatus}</Badge>
            {qc && <Badge>{qc.width}×{qc.height}px · {qc.dpi ?? "?"} DPI</Badge>}
          </div>
          {mandatoryFail.length > 0 && <Notice tone="red" title="Mandatory print checks failed">{mandatoryFail.map((c) => c.label).join(", ")} — request a revision instead.</Notice>}
          {d?.ipStatus === "flagged" && (
            <Notice tone="red" title="IP screen flagged this design">
              {qc?.ip.hits.join(", ")}. {opts.role === "owner" && !opts.token ? (
                <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} /> I confirm I hold the rights to every element (owner override, logged).</label>
              ) : " Only the owner can approve with an explicit override."}
            </Notice>
          )}
          <Notice tone="blue">Approval does not publish anything. Publishing is a separate, explicit step{opts.token ? "" : " (unless auto-publish is enabled in Settings)"}.</Notice>
          <Textarea placeholder="Optional note for the audit log" value={text} onChange={(e) => setText(e.target.value)} className="min-h-14" />
        </div>
      </Modal>

      <Modal
        open={dlg?.kind === "reject"}
        onOpenChange={(v) => !v && setDlg(null)}
        title={`Reject “${d?.name}”?`}
        description="The design leaves the approval queue. You can still restore it from its version history."
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="danger" loading={act.isPending} onClick={() => d && act.mutate({ id: d.id, body: opts.token ? { decision: "reject", confirm: true, note: text || undefined } : { action: "reject", confirm: true, note: text || undefined }, label: `Rejected “${d.name}”` })}>Reject design</Button>
          </>
        }
      >
        <Textarea autoFocus placeholder="Reason (helps the design agents learn what you don't want)" value={text} onChange={(e) => setText(e.target.value)} />
      </Modal>

      <Modal
        wide
        open={isRevise}
        onOpenChange={(v) => !v && setDlg(null)}
        title={`Request revision — “${d?.name}”`}
        description="Every revision becomes a new version. The current version is never overwritten."
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="primary" loading={act.isPending} disabled={!text.trim()} onClick={() => d && act.mutate({ id: d.id, body: opts.token ? { decision: "revise", note: text } : { action: "revise", instruction: text }, label: "Revision queued — a new version is being generated" })}>Generate new version</Button>
          </>
        }
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          {REVISION_CHIPS.map((c) => (
            <button key={c} onClick={() => setText((t) => (t ? `${t}. ${c}` : c))} className="rounded-full border border-line px-2.5 py-1 text-xs hover:bg-surface-2">{c}</button>
          ))}
        </div>
        <Textarea autoFocus placeholder="Describe the change, e.g. “Make it more vintage and change the main colour to cream”" value={text} onChange={(e) => setText(e.target.value)} className="min-h-24" />
      </Modal>

      <Modal
        wide
        open={dlg?.kind === "prompt"}
        onOpenChange={(v) => !v && setDlg(null)}
        title="Edit creative brief"
        description="The brief guides future generations and revisions of this design. It doesn't change existing versions."
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="primary" onClick={async () => { if (!d) return; try { await api(`/api/designs/${d.id}`, { method: "PATCH", body: { prompt: text } }); toast.success("Brief saved"); setDlg(null); } catch (e) { toast.error(String(e instanceof Error ? e.message : e)); } }}>Save brief</Button>
          </>
        }
      >
        <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-32" />
      </Modal>

      <Modal
        open={dlg?.kind === "variations"}
        onOpenChange={(v) => !v && setDlg(null)}
        title={`Generate variations of “${d?.name}”`}
        description="Each variation is a separate design so you can approve them individually."
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="primary" loading={act.isPending} onClick={() => d && act.mutate({ id: d.id, body: { action: "variations", count: num, instruction: text }, label: `${num} variations queued` })}>Generate {num}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-1.5">{[2, 3, 4, 6].map((n) => <button key={n} onClick={() => setNum(n)} className={cn("h-9 w-12 rounded-lg border text-sm", num === n ? "border-fg bg-surface-2 font-semibold" : "border-line")}>{n}</button>)}</div>
          <Textarea placeholder="Optional direction, e.g. “more retro”" value={text} onChange={(e) => setText(e.target.value)} className="min-h-14" />
        </div>
      </Modal>

      <Modal
        open={dlg?.kind === "collection"}
        onOpenChange={(v) => !v && setDlg(null)}
        title="Add to collection"
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="primary" loading={act.isPending} onClick={() => d && act.mutate({ id: d.id, body: { action: "collection", collectionId: colId || null }, label: colId ? "Added to collection" : "Removed from collection" })}>Save</Button>
          </>
        }
      >
        <Select value={colId} onChange={(e) => setColId(e.target.value)}>
          <option value="">— No collection —</option>
          {collections.data?.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Modal>

      <Modal
        open={dlg?.kind === "publish"}
        onOpenChange={(v) => !v && setDlg(null)}
        title={`Publish “${d?.name}”?`}
        description="This sends the product to every connected channel that passes validation. Each channel's checks run first; anything that fails is reported and nothing is published there."
        footer={
          <>
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="outline" onClick={() => { setDlg(null); location.href = `/publisher?product=${d?.productId ?? ""}`; }}>Review listings first</Button>
            <Button
              variant="primary"
              loading={act.isPending}
              onClick={async () => {
                if (!d) return;
                try {
                  const r = await api<{ results: { channel: string; ok: boolean; failed?: { label: string }[] }[] }>(`/api/designs/${d.id}/action`, { body: { action: "publish", activate: true } });
                  for (const x of r.results) x.ok ? toast.success(`${x.channel}: publishing queued`) : toast.error(`${x.channel}: ${x.failed?.map((f) => f.label).join(", ")}`);
                  setDlg(null);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : String(e));
                }
              }}
            >
              Publish now
            </Button>
          </>
        }
      />
    </>
  );
  return { open, copyPreview, copyApproval, download, retry, node, pending: act.isPending };
}
