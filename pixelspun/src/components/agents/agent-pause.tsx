"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { api, errText } from "../api";
import { Button } from "../ui";

export function AgentPauseButton({ agentKey, paused }: { agentKey: string; paused: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <Button size="sm" variant={paused ? "primary" : "warn"} disabled={busy} onClick={async () => {
        setBusy(true);
        setErr(null);
        try {
          await api(`/api/agents/${agentKey}`, { method: "POST", json: { paused: !paused } });
          router.refresh();
        } catch (e) {
          setErr(errText(e));
        } finally {
          setBusy(false);
        }
      }}>{paused ? <><Play size={13} /> Resume</> : <><Pause size={13} /> Pause</>}</Button>
      {err && <span className="text-xs text-err">{err}</span>}
    </>
  );
}
