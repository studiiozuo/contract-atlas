import type { Metadata } from "next";
import { CheckCircle2, CircleAlert, CircleMinus } from "lucide-react";
import { Icp, Offer, SendWindow } from "@sp/db";
import { identityProblems } from "@sp/sender";
import { PageHeader, Panel } from "@/components/page-header";
import { getSettingsPage, keyStatus } from "@/lib/data";
import { SettingsForm } from "./settings-form";
import { Suppressions } from "./suppressions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { settings: s, suppressions } = await getSettingsPage();
  const icp = Icp.safeParse(s?.icp);
  const offer = Offer.safeParse(s?.offer);
  const fu = Array.isArray(s?.followupDays) ? (s.followupDays as number[]) : [4, 9];
  const sp = (s?.sendSpacingSec ?? {}) as { min?: number; max?: number };
  const keys = keyStatus();
  const serverTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const saved = SendWindow.safeParse(s?.sendWindow);
  const win = saved.success ? saved.data : { enabled: false, days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", timeZone: serverTz };
  const timeZones = Intl.supportedValuesOf("timeZone");
  const identity = identityProblems(s && { studioName: s.studioName, senderName: s.senderName, senderEmail: s.senderEmail, postalAddress: s.postalAddress, portfolioUrl: s.portfolioUrl });

  const initial = {
    studioName: s?.studioName ?? "",
    portfolioUrl: s?.portfolioUrl ?? "",
    senderName: s?.senderName ?? "",
    senderEmail: s?.senderEmail ?? "",
    postalAddress: s?.postalAddress ?? "",
    industries: icp.success ? icp.data.industries.join(", ") : "",
    sizes: icp.success ? icp.data.sizes.join(", ") : "",
    locations: icp.success ? icp.data.locations.join(", ") : "",
    icpNotes: icp.success ? icp.data.notes : "",
    services: offer.success ? offer.data.services.join(", ") : "",
    priceMin: offer.success ? String(offer.data.priceMin) : "",
    priceMax: offer.success ? String(offer.data.priceMax) : "",
    currency: offer.success ? offer.data.currency : "USD",
    pitch: offer.success ? offer.data.pitch : "",
    tone: s?.tone ?? "",
    dailySendCap: String(s?.dailySendCap ?? 30),
    minScore: String(s?.minScore ?? 60),
    followup1: String(fu[0] ?? 4),
    followup2: String(fu[1] ?? 9),
    spacingMin: String(sp.min ?? 90),
    spacingMax: String(sp.max ?? 420),
    windowEnabled: win.enabled ? "on" : "",
    windowDays: win.days.join(","),
    windowStart: win.start,
    windowEnd: win.end,
    windowTz: win.timeZone,
  };

  return (
    <>
      <PageHeader title="Settings" description="What the agents look for, what they offer, and how sending behaves." />
      {identity.length > 0 && (
        <div role="status" className="mb-4 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm">
          <p className="flex items-center gap-1.5 font-medium"><CircleAlert aria-hidden className="size-4" /> Emails can&apos;t be sent until these are real:</p>
          <ul className="mt-1 list-disc pl-6 text-xs">{identity.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <SettingsForm initial={initial} timeZones={timeZones} />
        <div className="grid content-start gap-4">
          <Panel title="API keys" description="Read from .env at the workspace root. Values are never shown.">
            <ul className="grid gap-2.5">
              {keys.map((k) => {
                const Icon = k.set ? CheckCircle2 : k.required ? CircleAlert : CircleMinus;
                return (
                  <li key={k.key} className="flex items-start gap-2.5 text-sm">
                    <Icon aria-hidden className={k.set ? "mt-0.5 size-4 text-good" : k.required ? "mt-0.5 size-4 text-warning" : "mt-0.5 size-4 text-muted-foreground"} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="font-medium">{k.label}</span>
                        <span className="text-xs text-muted-foreground">{k.set ? "Set" : k.required ? "Missing" : "Not set (optional)"}</span>
                      </div>
                      <div className="text-xs text-muted-foreground"><code className="font-mono">{k.key}</code> · {k.use}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Edit <code className="font-mono">.env</code> and restart the dashboard to pick up changes.</p>
          </Panel>
          <Suppressions items={suppressions.map((x) => ({ id: x.id, kind: x.kind, value: x.value, reason: x.reason, createdAt: x.createdAt.toISOString() }))} />
        </div>
      </div>
    </>
  );
}
