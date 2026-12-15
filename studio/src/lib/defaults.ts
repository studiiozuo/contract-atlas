import type { IndustryRow, Package, Settings } from "./types";

export const DEFAULT_PACKAGES: Package[] = [
  { id: "pilot", name: "Pilot", priceUsd: 300, items: ["One short animated demonstration", "Creative direction", "Defined revision allowance (1 round)"], episodes: 1, episodeSeconds: 30, estCostUsd: 90, revisions: 1 },
  { id: "starter", name: "Starter", priceUsd: 500, items: ["One complete animated marketing video", "Customized storytelling", "Defined commercial usage rights"], episodes: 1, episodeSeconds: 90, estCostUsd: 150, revisions: 2 },
  { id: "season", name: "Season", priceUsd: 2000, items: ["Ten animated episodes", "Approximately 90 seconds per episode", "Consistent character direction", "Sequential storyline"], episodes: 10, episodeSeconds: 90, estCostUsd: 700, revisions: 2 },
  { id: "professional", name: "Professional", priceUsd: 5000, items: ["Premium animated season", "Character development", "Campaign strategy", "Promotional cutdowns"], episodes: 10, episodeSeconds: 90, estCostUsd: 1600, revisions: 3 },
  { id: "enterprise", name: "Enterprise", priceUsd: 10000, priceIsFloor: true, items: ["Original branded animated universe", "Multiple content campaigns", "Expanded production services", "Customized licensing agreement"], episodes: 20, episodeSeconds: 90, estCostUsd: 3500, revisions: 3 },
];

export function defaultSettings(): Settings {
  return {
    id: "settings",
    studioName: "Your Animation Studio",
    senderName: "",
    senderEmail: "",
    replyTo: "",
    postalAddress: "",
    website: "",
    monthlyBudgetUsd: Number(process.env.MONTHLY_BUDGET_USD ?? 100),
    dailyPaidCallLimit: 150,
    suspendOptionalWhenOverBudget: true,
    searchCacheHours: 72,
    researchRefreshDays: 30,
    packages: DEFAULT_PACKAGES,
    dailyTargets: { discovered: 100, qualified: 25, highPriority: 10, concepts: 10, proposals: 5 },
    workflowApproved: false,
    workflowSchedule: "17 14 * * *",
    followUpDays: [3, 7, 14],
    discovery: { countries: ["United States"], industries: ["AI startups", "SaaS companies", "Music labels", "Educational platforms", "Marketing agencies"], sizes: [], keywords: [] },
    updatedAt: new Date().toISOString(),
  };
}

const C = {
  corp: "Corporate storytelling",
  product: "Product storytelling",
  episodic: "Branded episodic content",
  edu: "Educational animation",
  music: "Music entertainment",
  anime: "Premium anime",
  cine: "Cinematic animation",
  urban: "Urban storytelling",
  myth: "Mythology adaptations",
  bathtub: "Bathtub CEOs",
};

/** fitWeight = how naturally the industry buys animation; recurringWeight = how likely it buys episodic/recurring content. */
export const DEFAULT_INDUSTRIES: Omit<IndustryRow, "id">[] = [
  { name: "AI startups", fitWeight: 0.95, recurringWeight: 0.7, categories: [C.product, C.bathtub, C.corp, C.episodic] },
  { name: "Technology companies", fitWeight: 0.85, recurringWeight: 0.6, categories: [C.product, C.corp, C.episodic] },
  { name: "SaaS companies", fitWeight: 0.95, recurringWeight: 0.75, categories: [C.product, C.bathtub, C.episodic, C.edu] },
  { name: "Advertising agencies", fitWeight: 0.8, recurringWeight: 0.95, categories: [C.episodic, C.cine, C.corp] },
  { name: "Marketing agencies", fitWeight: 0.85, recurringWeight: 0.95, categories: [C.episodic, C.product, C.corp] },
  { name: "Music labels", fitWeight: 0.9, recurringWeight: 0.8, categories: [C.music, C.anime, C.urban, C.cine] },
  { name: "Independent recording artists", fitWeight: 0.85, recurringWeight: 0.5, categories: [C.music, C.anime, C.urban] },
  { name: "YouTube creators", fitWeight: 0.8, recurringWeight: 0.9, categories: [C.episodic, C.anime, C.myth] },
  { name: "Educational platforms", fitWeight: 0.95, recurringWeight: 0.9, categories: [C.edu, C.episodic, C.myth] },
  { name: "Corporate training companies", fitWeight: 0.9, recurringWeight: 0.85, categories: [C.edu, C.corp] },
  { name: "Financial technology companies", fitWeight: 0.9, recurringWeight: 0.65, categories: [C.product, C.bathtub, C.edu, C.corp] },
  { name: "Fashion brands", fitWeight: 0.7, recurringWeight: 0.7, categories: [C.anime, C.cine, C.urban, C.episodic] },
  { name: "E-commerce brands", fitWeight: 0.75, recurringWeight: 0.75, categories: [C.product, C.episodic] },
  { name: "Gaming companies", fitWeight: 0.9, recurringWeight: 0.8, categories: [C.anime, C.cine, C.myth] },
  { name: "Entertainment studios", fitWeight: 0.75, recurringWeight: 0.8, categories: [C.cine, C.anime, C.myth] },
  { name: "Podcast networks", fitWeight: 0.8, recurringWeight: 0.9, categories: [C.episodic, C.bathtub, C.urban] },
  { name: "Crowdfunding campaigns", fitWeight: 0.85, recurringWeight: 0.3, categories: [C.product, C.cine] },
  { name: "Nonprofit organizations", fitWeight: 0.75, recurringWeight: 0.6, categories: [C.corp, C.edu, C.cine] },
];

export function industryProfile(name: string, rows: IndustryRow[] = []): Omit<IndustryRow, "id"> {
  const all = rows.length ? rows : DEFAULT_INDUSTRIES.map((r) => ({ ...r, id: r.name }));
  return all.find((r) => r.name.toLowerCase() === name.toLowerCase()) ?? { name, fitWeight: 0.6, recurringWeight: 0.5, categories: [C.corp, C.product] };
}
