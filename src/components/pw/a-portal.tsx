"use client";
// Customer portal: send a message or request a revision. Posts to the token-scoped portal API.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, cx, input } from "./ui";

export function PortalMessageForm({ token, canRevise }: { token: string; canRevise: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<"message" | "revision">("message");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null); setDone(null);
    try {
      const res = await fetch(`/api/store/portal/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, body: body.trim() }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Could not send. Please try again.");
      setBody("");
      setDone(kind === "revision" ? "Revision request sent. We'll update this page when it's in progress." : "Message sent.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="mt-4 space-y-2 border-t border-pw-line pt-4">
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setKind("message")} className={cx(btn.base, kind === "message" ? btn.primary : btn.ghost, "px-3 py-1 text-[12px]")}>Message</button>
        {canRevise && <button type="button" onClick={() => setKind("revision")} className={cx(btn.base, kind === "revision" ? btn.primary : btn.ghost, "px-3 py-1 text-[12px]")}>Request revision</button>}
      </div>
      <textarea rows={3} className={input} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} placeholder={kind === "revision" ? "Describe exactly what should change…" : "Write a message to PixelSpun…"} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || body.trim().length < 2} className={cx(btn.base, btn.primary)}>{busy ? "Sending…" : kind === "revision" ? "Send revision request" : "Send message"}</button>
        {done && <span className="text-[12px] text-pw-emerald">{done}</span>}
        {error && <span role="alert" className="text-[12px] text-pw-red">{error}</span>}
      </div>
    </form>
  );
}
