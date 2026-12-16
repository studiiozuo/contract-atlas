"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { addContact } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AddContact({ companyId, hint }: { companyId: string; hint?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus aria-hidden /> Add contact</Button>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
    );
  }

  return (
    <form
      className="mt-3 grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await addContact({
            companyId,
            email: String(f.get("email") ?? ""),
            name: String(f.get("name") ?? ""),
            role: String(f.get("role") ?? ""),
          });
          if (!r.ok) return void setError(r.error);
          setError(null);
          setOpen(false);
          toast.success(r.message);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="contact-email">Business email</Label>
        <Input id="contact-email" name="email" type="email" required autoFocus placeholder="marketing@company.com" aria-invalid={!!error} aria-describedby={error ? "contact-error" : undefined} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="contact-name">Name <span className="text-muted-foreground">(optional)</span></Label>
        <Input id="contact-name" name="name" maxLength={120} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="contact-role">Role <span className="text-muted-foreground">(optional)</span></Label>
        <Input id="contact-role" name="role" maxLength={120} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>Add</Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => { setOpen(false); setError(null); }}>Cancel</Button>
      </div>
      {error && <p id="contact-error" role="status" className="text-xs text-critical sm:col-span-4">{error}</p>}
    </form>
  );
}
