"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { CompanyStatus } from "@sp/db";
import { COMPANY_STATUSES } from "@sp/db/types";
import { continueLeads, deleteLeads, setLeadStatus, suppressLeads, type ActionResult } from "@/app/actions";
import { Confirm } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COMPANY_LOOK } from "@/lib/status";

export function LeadActions({ id, name, status, canProcess }: { id: string; name: string; status: CompanyStatus; canProcess: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      if (after) after(); else router.refresh();
    });

  return (
    <>
      <Select value={status} onValueChange={(s) => run(() => setLeadStatus([id], s as CompanyStatus))} disabled={pending}>
        <SelectTrigger size="sm" aria-label="Status" className="w-40 bg-card"><SelectValue /></SelectTrigger>
        <SelectContent>
          {COMPANY_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPANY_LOOK[s].label}</SelectItem>)}
        </SelectContent>
      </Select>
      {canProcess && (
        <Button size="sm" variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => continueLeads([id]))}>
          <Play aria-hidden /> Research, score &amp; draft
        </Button>
      )}
      <Confirm
        title={`Suppress ${name}?`}
        description="The domain goes on the suppression list, unsent emails are withdrawn and the lead is disqualified."
        confirmLabel="Suppress"
        onConfirm={() => run(() => suppressLeads([id]))}
        trigger={<Button size="sm" variant="outline" className="bg-card" disabled={pending}><Ban aria-hidden /> Suppress</Button>}
      />
      <Confirm
        title={`Delete ${name}?`}
        description="Erases the company, contacts, research, score, emails and timeline. It can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => run(() => deleteLeads([id]), () => router.push("/leads"))}
        trigger={<Button size="sm" variant="destructive" disabled={pending} aria-label="Delete lead"><Trash2 aria-hidden /></Button>}
      />
    </>
  );
}
