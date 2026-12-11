"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, errText } from "../api";
import { Button } from "../ui";

/** Advance the queue one cycle (the worker does this continuously when running). */
export function RunCycle({ label = "Run cycle" }: { label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ ran: number; skipped: string | null }>("/api/workforce/tick", { method: "POST" });
      setMsg(r.skipped ? `Skipped: ${r.skipped.replace(/_/g, " ")}` : `Ran ${r.ran} task${r.ran === 1 ? "" : "s"}`);
      router.refresh();
    } catch (e) {
      setMsg(errText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-2">
      {msg && <span className="text-xs text-muted" role="status">{msg}</span>}
      <Button onClick={run} disabled={busy} title="Run one orchestration cycle now"><RefreshCw size={15} className={busy ? "animate-spin" : ""} /> {label}</Button>
    </div>
  );
}
