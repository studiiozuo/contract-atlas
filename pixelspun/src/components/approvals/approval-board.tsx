"use client";
import { When, utc } from "../radar/when";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, FilePenLine, ShieldCheck, X } from "lucide-react";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Empty, PageHeader, statusTone, Table, Textarea } from "../ui";
import { secs } from "@/lib/format";
import type { ApprovalQueue } from "@/lib/views/approvals";

const KIND: Record<string, string> = { clip_publication: "Clip publication", compliance_review: "Compliance review", budget_authorization: "Budget authorization", campaign_activation: "Campaign activation", paid_service: "Paid service" };
const media = (key: string) => `/api/media?key=${encodeURIComponent(key)}`;

function Item({ item, canDecide }: { item: ApprovalQueue["items"][number]; canDecide: boolean }) {
  const router = useRouter();
  const { approval: a, clip, campaign } = item;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function decide(decision: "approved" | "rejected" | "revision_requested") {
    if (decision !== "approved" && !note.trim()) return setErr("Add a note explaining the rejection or the requested revision.");
    setBusy(decision);
    setErr(null);
    try {
      await api(`/api/approvals/${a.id}`, { method: "POST", json: { decision, note } });
      router.refresh();
    } catch (e) {
      setErr(errText(e));
      setBusy(null);
    }
  }
  const missing = clip ? clip.required_hashtags.filter((h) => !clip.caption.toLowerCase().includes(h.toLowerCase())) : [];
  return (
    <Card>
      <CardHeader title={a.title} sub={<>{KIND[a.kind] ?? a.kind} · requested by {a.requested_by_agent ?? "system"} · {<When iso={a.created_at} />}</>} action={<Badge tone="yellow">pending</Badge>} />
      <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,260px)_1fr]">
        {clip ? (
          <video controls playsInline preload="metadata" poster={clip.thumb_key ? media(clip.thumb_key) : undefined} className="aspect-[9/16] w-full max-w-[260px] rounded-lg border border-line bg-black" src={media(clip.video_key)} aria-label={`Preview of ${clip.title}`} />
        ) : null}
        <div className={cn("min-w-0 space-y-3 text-sm", !clip && "md:col-span-2")}>
          {a.summary && <p className="whitespace-pre-line text-muted">{a.summary}</p>}
          {campaign && <Link className="text-xs text-accent-2" href={`/radar/${campaign.id}`}>Open campaign “{campaign.name}” →</Link>}
          {clip && (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone={clip.quality?.passed ? "green" : "yellow"}>Quality {clip.quality ? clip.quality.score : "—"}</Badge>
                <Badge tone="gray">{secs(clip.duration_s)}</Badge>
                <Badge tone="gray">{clip.campaign}</Badge>
                <Link className="text-accent-2" href={`/studio/${clip.project_id}`}>Open in editor →</Link>
              </div>
              {clip.quality && clip.quality.issues.length > 0 && <ul className="list-disc pl-4 text-xs text-warn">{clip.quality.issues.map((i, k) => <li key={k}>{i}</li>)}</ul>}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Publish caption</div>
                <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-panel-2 p-2 font-sans text-xs">{clip.caption || "—"}</pre>
              </div>
              <div className="flex flex-wrap gap-1">{clip.hashtags.map((h) => <Badge key={h} tone="blue">{h}</Badge>)}</div>
              {missing.length > 0 && <p className="text-xs text-err">Missing required hashtags: {missing.join(" ")}</p>}
              {clip.required_disclosure && !clip.caption.toLowerCase().includes(clip.required_disclosure.toLowerCase()) && <p className="text-xs text-err">Required disclosure “{clip.required_disclosure}” not found in caption.</p>}
              <p className="num truncate text-[10px] text-muted" title={clip.sha256}>render sha256 {clip.sha256.slice(0, 16)}…</p>
            </>
          )}
          {item.approval.kind === "clip_publication" && !clip && <p className="text-xs text-err">The render for this approval is missing — it will be marked stale on decision.</p>}
          {canDecide && (
            <div className="space-y-2">
              <Textarea aria-label="Decision note" rows={2} maxLength={2000} placeholder="Note (required to reject or request a revision)" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={!!busy} onClick={() => decide("approved")}><Check size={14} /> {busy === "approved" ? "Signing…" : "Approve"}</Button>
                <Button variant="warn" disabled={!!busy} onClick={() => decide("revision_requested")}><FilePenLine size={14} /> Request revision</Button>
                <Button variant="danger" disabled={!!busy} onClick={() => decide("rejected")}><X size={14} /> Reject</Button>
              </div>
              {err && <p role="alert" className="whitespace-pre-line text-xs text-err">{err}</p>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

export function ApprovalBoard({ data, canDecide }: { data: ApprovalQueue; canDecide: boolean }) {
  return (
    <div>
      <PageHeader n="06" title="Approval Queue" sub="Nothing is published, and no compliance exception or spending is authorized, without a human decision here." />
      <Card className="mb-4 flex gap-3 p-3 text-xs text-muted">
        <ShieldCheck size={18} className="shrink-0 text-accent" />
        <p>Approving creates an <b className="text-fg">HMAC-signed approval record</b> bound to the hash of this exact render (its sha256), the publish caption and the clip range. If the clip is edited or re-rendered, the signature no longer matches and publishing is refused until it is approved again.</p>
      </Card>
      <div className="space-y-4">
        {data.items.length === 0 ? <Empty title="Nothing waiting for approval">Agents will queue rendered clips and compliance questions here.</Empty> : data.items.map((it) => <Item key={it.approval.id} item={it} canDecide={canDecide} />)}
      </div>
      <Card className="mt-6">
        <CardHeader title="Decision history" sub="Last 50 decided or expired approvals" />
        {data.history.length === 0 ? <p className="p-4 text-sm text-muted">No decisions yet.</p> : (
          <Table head={["Approval", "Status", "Decided by", "When", "Signature", "Note"]}>
            {data.history.map((h) => (
              <tr key={h.id}>
                <td className="max-w-[260px]"><div className="truncate">{h.title}</div><div className="text-[10px] text-muted">{KIND[h.kind] ?? h.kind}</div></td>
                <td><Badge tone={statusTone(h.status === "revision_requested" ? "review" : h.status)}>{h.status.replace("_", " ")}</Badge></td>
                <td className="text-xs">{h.decided_by ?? "—"}</td>
                <td className="text-xs text-muted">{<When iso={h.decided_at ?? h.updated_at} />}</td>
                <td className="num text-xs">{h.signature ? `${h.signature}…` : "—"}</td>
                <td className="max-w-[240px] truncate text-xs text-muted" title={h.note ?? ""}>{h.note || "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
