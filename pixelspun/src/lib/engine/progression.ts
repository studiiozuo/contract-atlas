// Office progression is driven ONLY by received payouts (cosmetic; never triggers spending).
export const OFFICE_LEVELS = [
  { level: 1, name: "Bedroom Startup", threshold: 0, description: "Basic desk, laptop and starter workstations." },
  { level: 2, name: "Creative Studio", threshold: 100, description: "Expanded desks and editing stations." },
  { level: 3, name: "Media Agency", threshold: 1000, description: "Dedicated research and production departments." },
  { level: 4, name: "Content Factory", threshold: 5000, description: "Larger office and rendering server room." },
  { level: 5, name: "Media Empire", threshold: 10000, description: "Executive floor and advanced media studio." },
  { level: 6, name: "Global Media HQ", threshold: 25000, description: "Multilevel international headquarters." },
  { level: 7, name: "PixelSpun Tower", threshold: 100000, description: "Luxury skyscraper and enterprise command center." },
] as const;

export function officeLevel(lifetimeReceivedUsd: number) {
  let cur: (typeof OFFICE_LEVELS)[number] = OFFICE_LEVELS[0];
  for (const l of OFFICE_LEVELS) if (lifetimeReceivedUsd >= l.threshold) cur = l;
  const next = OFFICE_LEVELS.find((l) => l.threshold > lifetimeReceivedUsd) ?? null;
  const progress = next ? (lifetimeReceivedUsd - cur.threshold) / (next.threshold - cur.threshold) : 1;
  return { current: cur, next, progress: Math.max(0, Math.min(1, progress)) };
}

export interface Counters { received_usd: number; clips_rendered: number; clips_published: number; submissions_approved: number; payouts: number }
export const ACHIEVEMENTS: { key: string; title: string; description: string; test: (c: Counters) => boolean }[] = [
  { key: "first_render", title: "First Cut", description: "Rendered the first clip.", test: (c) => c.clips_rendered >= 1 },
  { key: "first_publish", title: "Live!", description: "Registered the first published clip.", test: (c) => c.clips_published >= 1 },
  { key: "first_approval", title: "Approved", description: "First submission approved by a campaign.", test: (c) => c.submissions_approved >= 1 },
  { key: "first_payout", title: "First Dollar", description: "First payout actually received.", test: (c) => c.payouts >= 1 && c.received_usd > 0 },
  { key: "clips_10", title: "Ten Down", description: "10 clips rendered.", test: (c) => c.clips_rendered >= 10 },
  { key: "published_25", title: "Distribution Machine", description: "25 clips published.", test: (c) => c.clips_published >= 25 },
  ...OFFICE_LEVELS.slice(1).map((l) => ({ key: `received_${l.threshold}`, title: `$${l.threshold.toLocaleString()} Received`, description: `Unlocked ${l.name}.`, test: (c: Counters) => c.received_usd >= l.threshold })),
];
