"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveSettings } from "@/app/actions";
import { Panel } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Values = Record<string, string>;

function F({ name, label, hint, initial, textarea, ...rest }: {
  name: string; label: string; hint?: string; initial: Values; textarea?: boolean;
} & Omit<React.ComponentProps<"input">, "name">) {
  const id = `s-${name}`;
  const placeholderWarn = /\[[^\]]+\]/.test(initial[name] ?? "");
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {textarea
        ? <Textarea id={id} name={name} defaultValue={initial[name]} rows={3} required={rest.required} aria-describedby={hint ? `${id}-h` : undefined} />
        : <Input id={id} name={name} defaultValue={initial[name]} aria-describedby={hint ? `${id}-h` : undefined} {...rest} />}
      {(hint || placeholderWarn) && (
        <p id={`${id}-h`} className="text-xs text-muted-foreground">
          {placeholderWarn && <span className="font-medium text-foreground">Still a placeholder. </span>}
          {hint}
        </p>
      )}
    </div>
  );
}

export function SettingsForm({ initial }: { initial: Values }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="grid content-start gap-4"
      action={(fd) => start(async () => {
        setError(null);
        const r = await saveSettings(fd);
        if (!r.ok) return setError(r.error);
        toast.success(r.message);
        router.refresh();
      })}
    >
      <Panel title="Studio and sender" description="Used in every email. CAN-SPAM needs an honest sender and a real postal address.">
        <div className="grid gap-4 sm:grid-cols-2">
          <F initial={initial} name="studioName" label="Studio name" required />
          <F initial={initial} name="portfolioUrl" label="Portfolio URL" type="url" required placeholder="https://" />
          <F initial={initial} name="senderName" label="Sender name" required hint="A real person's name" />
          <F initial={initial} name="senderEmail" label="Sender email" type="email" required />
          <div className="sm:col-span-2"><F initial={initial} name="postalAddress" label="Postal address" required hint="Printed in the footer of every email" /></div>
        </div>
      </Panel>

      <Panel title="Ideal customer" description="Lists are comma separated.">
        <div className="grid gap-4 sm:grid-cols-2">
          <F initial={initial} name="industries" label="Industries" placeholder="SaaS, e-commerce, edtech" />
          <F initial={initial} name="sizes" label="Company sizes" placeholder="11-50, 51-200" />
          <F initial={initial} name="locations" label="Locations" placeholder="Austin, TX" />
          <F initial={initial} name="minScore" label="Qualify at score" type="number" min={0} max={100} required hint="Leads below this are disqualified, with the reason saved" />
          <div className="sm:col-span-2"><F initial={initial} name="icpNotes" label="Notes for the agents" textarea /></div>
        </div>
      </Panel>

      <Panel title="Offer and tone">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-3"><F initial={initial} name="services" label="Services" placeholder="Explainer videos, product animation" /></div>
          <F initial={initial} name="priceMin" label="Price from" type="number" min={0} required />
          <F initial={initial} name="priceMax" label="Price to" type="number" min={0} required />
          <F initial={initial} name="currency" label="Currency" maxLength={3} required />
          <div className="sm:col-span-3"><F initial={initial} name="pitch" label="One-line pitch" textarea /></div>
          <div className="sm:col-span-3"><F initial={initial} name="tone" label="Tone" textarea required hint="How the copywriter should sound" /></div>
        </div>
      </Panel>

      <Panel title="Sending" description="Used by the sender (Approval queue → Start sending, or pnpm sender run).">
        <div className="grid gap-4 sm:grid-cols-3">
          <F initial={initial} name="dailySendCap" label="Daily send cap" type="number" min={1} max={500} required />
          <F initial={initial} name="followup1" label="Follow-up 1 after (days)" type="number" min={1} max={60} required />
          <F initial={initial} name="followup2" label="Follow-up 2 after (days)" type="number" min={2} max={90} required />
          <F initial={initial} name="spacingMin" label="Min gap between sends (s)" type="number" min={10} max={3600} required />
          <F initial={initial} name="spacingMax" label="Max gap between sends (s)" type="number" min={10} max={7200} required />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Follow-ups go only if the lead hasn&apos;t replied, counted from the first email.</p>
      </Panel>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
        {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      </div>
    </form>
  );
}
