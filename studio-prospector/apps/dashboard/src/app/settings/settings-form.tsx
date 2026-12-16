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

export function SettingsForm({ initial, timeZones }: { initial: Values; timeZones: string[] }) {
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
        <SendHours initial={initial} timeZones={timeZones} />
      </Panel>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
        {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      </div>
    </form>
  );
}

const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]] as const;

function SendHours({ initial, timeZones }: { initial: Values; timeZones: string[] }) {
  const [enabled, setEnabled] = useState(initial.windowEnabled === "on");
  const days = new Set((initial.windowDays ?? "").split(",").filter(Boolean).map(Number));
  return (
    <fieldset className="mt-4 border-t pt-4">
      <legend className="sr-only">Send hours</legend>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="windowEnabled" defaultChecked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-signal" />
        Only send during set hours
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        Outside these hours approved emails wait. The daily cap resets at midnight in this time zone.
      </p>
      {/* Kept in the form while off (hidden, not disabled) so the values are saved for next time. */}
      <div className={`mt-3 grid gap-4 sm:grid-cols-3 ${enabled ? "" : "hidden"}`}>
        <div className="grid content-start gap-1.5 sm:col-span-3">
          <span className="text-sm font-medium" id="window-days">Days</span>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="window-days">
            {DAYS.map(([d, label]) => (
              <label key={d} className="flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm has-[:checked]:border-signal has-[:checked]:bg-signal-soft">
                <input type="checkbox" name="windowDay" value={d} defaultChecked={days.has(d)} className="size-3.5 accent-signal" />
                {label}
              </label>
            ))}
          </div>
        </div>
        <F initial={initial} name="windowStart" label="Send from" type="time" step={60} required />
        <F initial={initial} name="windowEnd" label="Send until" type="time" step={60} required />
        <F initial={initial} name="windowTz" label="Time zone" list="tz-list" required hint="Usually your own, or your leads' if they're elsewhere" />
        <datalist id="tz-list">{timeZones.map((z) => <option key={z} value={z} />)}</datalist>
      </div>
    </fieldset>
  );
}
