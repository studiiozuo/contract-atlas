"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, X } from "lucide-react";
import { toast } from "sonner";
import { addSuppression, removeSuppression } from "@/app/actions";
import { Panel } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDate } from "@/lib/format";

type Item = { id: string; kind: string; value: string; reason: string; createdAt: string };
const LOCKED = new Set(["unsubscribe", "complaint"]);

export function Suppressions({ items }: { items: Item[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("manual");
  const [q, setQ] = useState("");
  const shown = items.filter((i) => i.value.includes(q.trim().toLowerCase()));

  const act = (fn: () => ReturnType<typeof addSuppression>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      after?.();
      router.refresh();
    });

  return (
    <Panel title="Suppression list" description="Never emailed. Checked before every draft and every send.">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); act(() => addSuppression(value, reason), () => setValue("")); }}>
        <Input aria-label="Email or domain" placeholder="name@company.com or company.com" value={value} onChange={(e) => setValue(e.target.value)} className="h-8 min-w-0 flex-1" required />
        <Select value={reason} onValueChange={setReason}>
          <SelectTrigger size="sm" aria-label="Reason" className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["manual", "unsubscribe", "bounce", "complaint"].map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button size="sm" type="submit" disabled={pending}>Add</Button>
      </form>
      {items.length > 6 && <Input aria-label="Filter list" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} className="mt-3 h-8" />}
      <ul className="mt-3 max-h-80 divide-y overflow-y-auto">
        {shown.map((i) => (
          <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-xs">{i.value}</div>
              <div className="text-xs text-muted-foreground capitalize">{i.kind} · {i.reason} · {fmtDate(i.createdAt)}</div>
            </div>
            {LOCKED.has(i.reason) ? (
              <span title="Opt-outs stay on the list" className="text-muted-foreground"><Lock aria-label="Opt-out, can't be removed" className="size-3.5" /></span>
            ) : (
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Remove ${i.value}`} disabled={pending} onClick={() => act(() => removeSuppression(i.id))}>
                <X />
              </Button>
            )}
          </li>
        ))}
        {shown.length === 0 && <li className="py-3 text-center text-sm text-muted-foreground">Empty</li>}
      </ul>
    </Panel>
  );
}
