"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PIPELINE_STAGES, STAGE_LABEL } from "@/lib/types";
import { api } from "./client";

/** Moves a company to any pipeline stage (CRM rules — e.g. halting outreach on closed-lost — run server-side). */
export function StageMover({ id, current }: { id: string; current: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex flex-col">
      <select
        aria-label="Pipeline stage"
        disabled={busy}
        value={current}
        className="rounded-lg border border-line bg-white px-2 py-1 text-[13px]"
        onChange={async (e) => {
          setBusy(true);
          setErr(null);
          try {
            await api(`/api/companies/${id}`, "PATCH", { stage: e.target.value });
            router.refresh();
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : String(e2));
          } finally {
            setBusy(false);
          }
        }}
      >
        {PIPELINE_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
      </select>
      {err && <span className="text-[11.5px] text-red-600">{err}</span>}
    </span>
  );
}
