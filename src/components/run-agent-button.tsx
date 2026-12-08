"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn } from "./ui";
import { api } from "./client-utils";

export function RunAgentButton({ agentId, task, label, input }: { agentId: string; task: string; label: string; input?: Record<string, unknown> }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <Btn
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg("Running…");
          try {
            const r = await api<{ run: { status: string; error?: string; log: { message: string }[] } }>("/api/agents/run", "POST", { agentId, task, input: input ?? {} });
            setMsg(r.run.status === "succeeded" ? "Done" : r.run.error ?? r.run.log.at(-1)?.message ?? r.run.status);
            router.refresh();
          } catch (e) {
            setMsg(e instanceof Error ? e.message : "Error");
          }
          setBusy(false);
        }}
      >
        {label}
      </Btn>
      {msg && <span className="max-w-xs truncate text-[11px] text-muted" title={msg}>{msg}</span>}
    </span>
  );
}
