"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Rocket } from "lucide-react";
import { api, ApiError, errText } from "../api";
import { Badge, Button, statusTone, type Tone } from "../ui";
import type { Campaign } from "@/lib/db/types";

export interface Qual { kind: "prediction"; profitability_score: number; expected_net_per_clip_usd: number; expected_reward_per_clip_usd: number; budget_exhaustion_risk: string }
export interface Compl { result: "pass" | "review" | "fail"; findings: { check: string; status: string; detail: string; evidence?: string }[]; open_questions: string[]; evaluated_at: string }
export const qualOf = (c: Campaign) => c.qualification as unknown as Qual | null;
export const complOf = (c: Campaign) => c.compliance as unknown as Compl | null;

export const STATUS_HELP: Record<string, string> = {
  DISCOVERED: "Imported; checks queued",
  UNDER_REVIEW: "Needs human review",
  APPROVED: "Checks passed; ready to activate",
  ACTIVE: "Production open",
  PAUSED: "Paused",
  BUDGET_EXHAUSTED: "Campaign budget used up",
  EXPIRED: "Past expiry date",
  REJECTED: "Rejected",
};

export function complianceTone(r?: string): Tone {
  return r === "pass" ? "green" : r === "fail" ? "red" : r === "review" ? "yellow" : "gray";
}
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone(status)}>{status.replace("_", " ")}</Badge>;
}

/** ACTIVATE gate mirrors the server: qualification exists AND (compliance pass OR signed human compliance approval). Server re-checks. */
export function canActivate(c: Campaign, humanApproved: boolean) {
  if (c.status === "ACTIVE" || ["REJECTED", "EXPIRED", "BUDGET_EXHAUSTED"].includes(c.status)) return false;
  const comp = complOf(c);
  return !!qualOf(c) && comp?.result !== "fail" && (comp?.result === "pass" || humanApproved);
}

export function ActivateButton({ c, humanApproved, disabled, size = "md" }: { c: Campaign; humanApproved: boolean; disabled?: boolean; size?: "sm" | "md" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string[] | null>(null);
  const ok = canActivate(c, humanApproved);
  const why = !qualOf(c) ? "Waiting for financial qualification" : complOf(c)?.result === "fail" ? "Compliance failed" : complOf(c)?.result !== "pass" && !humanApproved ? "Compliance needs human review" : "";
  async function go() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/campaigns/${c.id}/activate`, { method: "POST" });
      router.refresh();
    } catch (e) {
      setErr(e instanceof ApiError && Array.isArray(e.details) ? (e.details as string[]) : [errText(e)]);
    } finally {
      setBusy(false);
    }
  }
  if (c.status === "ACTIVE") return <Badge tone="green">Active</Badge>;
  return (
    <div>
      <Button size={size} variant={ok ? "primary" : "secondary"} disabled={!ok || busy || disabled} onClick={go} title={ok ? "Activate campaign" : why}>
        <Rocket size={14} /> {busy ? "Activating…" : "ACTIVATE"}
      </Button>
      {!ok && why && <p className="mt-1 text-[11px] text-muted">{why}</p>}
      {err && (
        <ul role="alert" className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-err">
          {err.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      )}
    </div>
  );
}
