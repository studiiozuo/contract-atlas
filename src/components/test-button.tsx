"use client";
import { useState } from "react";
import { Btn } from "./ui";
import { api } from "./client-utils";

export function TestButton({ service }: { service: string }) {
  const [r, setR] = useState<{ ok: boolean; ms: number; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col items-start gap-0.5">
      <Btn disabled={busy} onClick={async () => { setBusy(true); try { setR(await api("/api/integrations/test", "POST", { service })); } catch (e) { setR({ ok: false, ms: 0, detail: e instanceof Error ? e.message : "Error" }); } setBusy(false); }}>{busy ? "Testing…" : "Test"}</Btn>
      {r && <span className={`max-w-56 text-[10.5px] ${r.ok ? "text-pos" : "text-neg"}`}>{r.ok ? "✓" : "✗"} {r.detail} ({r.ms} ms)</span>}
    </div>
  );
}
