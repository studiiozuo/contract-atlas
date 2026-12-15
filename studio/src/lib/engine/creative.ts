// Template-based creative concepts used when Claude is not configured. They are built from the
// company's own verified facts (name, industry, headings, products, missing assets) and always
// labelled "template" in the UI so they are never mistaken for bespoke creative work.
import type { Company, CreativeConcept, Package, WebsiteAudit } from "../types";

type Draft = Omit<CreativeConcept, "id" | "companyId" | "createdAt" | "generatedBy" | "demo">;

const STYLE_BY_INDUSTRY: Record<string, string[]> = {
  "Music labels": ["Premium 2D anime music-video style", "Cinematic 3D stylised", "Urban graphic-novel 2D"],
  "Independent recording artists": ["Premium 2D anime", "Urban graphic-novel 2D", "Cinematic 3D stylised"],
  "Educational platforms": ["Clean 2D explainer with recurring mascot", "3D cartoon classroom", "Mythology-inspired 2D anime"],
  "Corporate training companies": ["Clean 2D corporate storytelling", "3D cartoon workplace", "Whiteboard-to-2D hybrid"],
  "Gaming companies": ["Premium 2D anime lore series", "Cinematic 3D", "Mythology adaptation 2D"],
  "Fashion brands": ["Premium 2D anime lookbook", "Cinematic 3D stylised", "Urban graphic-novel 2D"],
};
const DEFAULT_STYLES = ["3D cartoon product storytelling", "Premium 2D anime", "Bathtub-CEO satirical 2D"];

export function templateConcepts(c: Company, audit: WebsiteAudit | null | undefined, packages: Package[]): Draft[] {
  const styles = STYLE_BY_INDUSTRY[c.industry] ?? DEFAULT_STYLES;
  const product = audit?.interpretation?.products?.[0] ?? audit?.headings?.[0] ?? `${c.name}'s core offer`;
  const audience = audit?.interpretation?.targetCustomers ?? `${c.industry.toLowerCase()} buyers`;
  const missing = audit?.interpretation?.missingAnimationAssets?.[0] ?? (audit && !audit.hasVideo ? "an explainer video" : "a recurring episodic series");
  const season = packages.find((p) => p.id === "season") ?? packages[0];
  const pro = packages.find((p) => p.id === "professional") ?? season;
  const starter = packages.find((p) => p.id === "starter") ?? season;
  return [
    {
      title: `${c.name}: The Origin Season`,
      storyline: `A 10-episode arc that follows a customer from the problem ${c.name} solves to the moment "${product}" changes their day. Each 90-second episode resolves one real objection from the sales cycle.`,
      creativeDirection: `Recurring protagonist who mirrors ${audience}; ${c.name}'s brand colours carry through every frame; each episode ends on a cliff-hanger that leads into the next.`,
      animationStyle: styles[0],
      targetAudience: audience,
      marketingObjective: `Fill the gap for ${missing} and build a weekly publishing rhythm`,
      characters: [
        { name: "The Customer", description: `Represents ${audience}` },
        { name: "The Guide", description: `Personifies ${c.name}'s product` },
      ],
      episodes: season.episodes,
      episodeSeconds: season.episodeSeconds,
      distribution: "Weekly drops on YouTube and LinkedIn; 15-second vertical cut-downs for TikTok, Reels and Shorts",
      budgetUsd: season.priceUsd,
      recurringStrategy: "Quarterly seasons; reuse characters and assets to cut cost per episode",
    },
    {
      title: `${c.name} in 90 Seconds`,
      storyline: `One flagship animated explainer that makes "${product}" understandable in 90 seconds, followed by three short feature spotlights.`,
      creativeDirection: "Visual metaphors for every abstract step; on-screen captions for silent autoplay",
      animationStyle: styles[1],
      targetAudience: audience,
      marketingObjective: "Raise landing-page conversion and shorten sales calls",
      characters: [{ name: "Narrator mascot", description: `A ${c.industry.toLowerCase()} mascot that can return in future videos` }],
      episodes: 1,
      episodeSeconds: starter.episodeSeconds,
      distribution: "Website hero section, sales decks, paid social",
      budgetUsd: starter.priceUsd,
      recurringStrategy: "Monthly feature-launch spotlights using the same mascot",
    },
    {
      title: `The ${c.name} Universe`,
      storyline: `A premium branded series built around an original character world inspired by ${c.name}'s mission, designed to earn attention rather than interrupt it.`,
      creativeDirection: "Character bible, world map and tone guide delivered first; episodes alternate story and behind-the-scenes",
      animationStyle: styles[2],
      targetAudience: `${audience} and the wider community around them`,
      marketingObjective: "Brand differentiation and an owned content franchise",
      characters: [
        { name: "Founder avatar", description: "Stylised version of the brand's voice" },
        { name: "Rival", description: "Embodies the status quo the company is fighting" },
      ],
      episodes: pro.episodes,
      episodeSeconds: pro.episodeSeconds,
      distribution: "YouTube series playlist, newsletter, community channels, event screens",
      budgetUsd: pro.priceUsd,
      recurringStrategy: "Annual universe licence with seasonal campaigns",
    },
  ];
}

// ---------------------------------------------------------------- buying-signal classifier
const CONFIRMED = /\b(rfp|request for proposals?|rfq|request for quotes?|seeking (an? )?(animation|video|creative) (studio|agency|vendor|partner)|looking for (an? )?(animator|animation studio|video production)|hiring (a|an) (freelance )?(animator|motion designer)|tender|call for proposals)\b/i;
const SPECULATIVE = /\b(animation|animated|explainer video|video production|motion graphics|music video|brand campaign|content marketing|video content|launch campaign|marketing manager|content (lead|manager|director)|creative director)\b/i;

export function classifySignal(text: string): { classification: "confirmed" | "speculative"; kind: string } | null {
  const kind = /music video/i.test(text) ? "music_video" : /\b(rfp|rfq|tender|proposal)\b/i.test(text) ? "rfp" : /\bhiring|job|career|role\b/i.test(text) ? "hiring" : /explainer|animation|animat/i.test(text) ? "animation_request" : /video/i.test(text) ? "video_request" : /course|education|curriculum/i.test(text) ? "education" : "campaign";
  if (CONFIRMED.test(text)) return { classification: "confirmed", kind };
  if (SPECULATIVE.test(text)) return { classification: "speculative", kind };
  return null;
}
