"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn } from "./ui";
import { api } from "./client-utils";

export function GenerateReportButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <span className="flex items-center gap-2">
      <Btn variant="primary" disabled={busy} onClick={async () => { setBusy(true); setMsg("Generating…"); try { await api("/api/reports", "POST"); setMsg("Done"); router.push("/reports"); router.refresh(); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } setBusy(false); }}>Generate today’s report</Btn>
      {msg && <span className="text-[11px] text-muted">{msg}</span>}
    </span>
  );
}
