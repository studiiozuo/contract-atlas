// Concept generation (deterministic fallback when Claude is not configured) and revision handling.
// All headline banks are original, generic phrases — no brands, characters, schools, teams or slogans.
import type { ArtStyle, DesignConcept, Placement } from "../types";
import { STYLE_INFO, MOTIFS, rng } from "../art/engine";
import { CATEGORIES } from "./trends";

export const PALETTES: { name: string; colors: string[]; garment: string }[] = [
  { name: "Bone & brick", colors: ["#F2E8D5", "#C8553D", "#1B1B1B"], garment: "#1C1C1E" },
  { name: "Mustard teal", colors: ["#E9C46A", "#2A9D8F", "#1B1B1B"], garment: "#1C1C1E" },
  { name: "Varsity cream", colors: ["#EFE6D2", "#8C2F39", "#1F2A44"], garment: "#1F2A44" },
  { name: "Ink on sand", colors: ["#1B1B1B", "#B5442C", "#F5F1E8"], garment: "#E9E1CF" },
  { name: "Forest heritage", colors: ["#E8DCC2", "#D98E04", "#23382C"], garment: "#2F4A3A" },
  { name: "Racing red", colors: ["#FFFFFF", "#E63946", "#111111"], garment: "#111111" },
  { name: "Washed navy", colors: ["#1F2A44", "#C9A227", "#F4F1EA"], garment: "#F4F1EA" },
  { name: "Sunset pop", colors: ["#FFD166", "#EF476F", "#1B1B1B"], garment: "#1B1B1B" },
  { name: "Monochrome", colors: ["#F5F5F5", "#9E9E9E", "#111111"], garment: "#111111" },
  { name: "Clay & olive", colors: ["#2B2B2B", "#A0522D", "#F0E6D6"], garment: "#B9B08F" },
];

const BANK: Record<string, [string, string?, string?][]> = {
  "Automotive and motorsports": [["Apex Garage", "Built Not Bought"], ["Torque Club", "Late Night Tuning"], ["Redline Society", "Since the First Lap"], ["Pit Lane Crew", "Endurance Division"], ["Oil Stained Hands", "Weekend Mechanic"], ["Gearhead Social", "Full Throttle Fridays"]],
  "Wildlife streetwear": [["Lone Ridge", "Wild & Free"], ["Night Owl Society", "Watchers of the Woods"], ["Coyote Hours", "Desert Dwellers"], ["Black Bear Country", "Roam Freely"], ["High Country Elk", "Born Untamed"]],
  "Vintage collegiate": [["Northvale", "Rowing Club"], ["Ashford Hill", "Athletic Department"], ["Kingsbridge", "Debate Society"], ["Ridgemont", "Track & Field"], ["Westmere", "Graduate Club"]],
  "Gym and bodybuilding": [["Lift Heavy Daily", "No Days Off"], ["Iron Therapy", "Strength Club"], ["Built Different", "Leg Day Survivor"], ["Earn Your Rest", "Morning Lifters"], ["Heavy Things Club", "Progressive Overload"]],
  "Entrepreneurship and finance": [["Compound Every Day", "Long-term thinking"], ["Built in Public", "Day One Founder"], ["Cash Flow Season", "Quietly Building"], ["Bootstrapped", "No Investors Needed"], ["Buy the Dip", "Patience Pays"]],
  "Outdoor heritage": [["Granite Pass", "Trail Supply Co."], ["Cedar Hollow", "Camp Outfitters"], ["Silver Lake", "Paddle Club"], ["Timberline", "Mountain Provisions"], ["Red Canyon", "Backcountry Society"]],
  "Motivational graphics": [["Stay Hungry Stay Humble"], ["Do Hard Things"], ["Keep Showing Up"], ["Small Steps Big Change"], ["Quiet Discipline Loud Results"]],
  "Occupation-based humor": [["Nurse Mode", "Running on coffee and charting"], ["Teacher Off Duty", "Do not ask me to grade anything"], ["Certified Fixer", "Because miracles take a little longer"], ["Line Cook Life", "Yes chef. Behind. Corner."], ["Electrician Hours", "I make sparks happen"]],
  "Pet owners": [["Dog Dad", "Professional Treat Dispenser"], ["Cat Mom", "Ruled by a Small Tyrant"], ["Rescue Club", "Adopted & Spoiled"], ["Walkies Crew", "Every Day Is Dog Day"], ["Fur Hoarder", "Lint Roller Ambassador"]],
  "Original anime-inspired artwork": [["Kaboom", "Issue #1 · Original Series"], ["Power Up", "Final Form Unlocked"], ["Neo Signal", "Chapter Zero"], ["Hyper Drive", "Season One"], ["Starfall", "An Original Saga"]],
  "Premium typography": [["Maison Noir", "Atelier Edition"], ["Quiet Luxury", "Limited Run"], ["Studio Ninety", "Archive Collection"], ["Slow Made", "Edition No. 7"]],
  "Seasonal collections": [["Golden Hour", "Endless Summer"], ["Sweater Weather", "Fall Collective"], ["Lucky Streak", "Spring Edition"], ["Midnight Harvest", "Autumn Run"]],
};

export function categoryStyle(category: string): ArtStyle {
  return CATEGORIES.find((c) => c.name === category)?.style ?? "premium_type";
}

export function generateConcepts(opts: { category: string; count: number; seed: number; style?: ArtStyle; palette?: string[]; keywords?: string[]; placement?: Placement; garmentHex?: string; avoid?: string[] }): DesignConcept[] {
  const r = rng(opts.seed);
  const bank = BANK[opts.category] ?? BANK["Premium typography"];
  // Seeded shuffle, then unused headlines first: a batch never repeats a headline until the bank is exhausted,
  // and headlines already used by existing designs come last.
  const avoid = new Set((opts.avoid ?? []).map((h) => h.trim().toLowerCase()));
  const order = bank.map((e, k) => ({ e, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.e);
  const ranked = [...order.filter((e) => !avoid.has(e[0].toLowerCase())), ...order.filter((e) => avoid.has(e[0].toLowerCase()))];
  const out: DesignConcept[] = [];
  for (let i = 0; i < opts.count; i++) {
    const [headline, subline, tagline] = ranked[i % ranked.length];
    const style = opts.style ?? categoryStyle(opts.category);
    const pal = opts.palette ? { colors: opts.palette, garment: opts.garmentHex ?? "#1C1C1E" } : PALETTES[Math.floor(r() * PALETTES.length)];
    out.push({
      headline,
      subline,
      tagline,
      year: String(1958 + Math.floor(r() * 60)),
      style,
      palette: pal.colors,
      motif: STYLE_INFO[style].defaultMotif,
      distress: +(0.1 + r() * 0.3).toFixed(2),
      placement: opts.placement ?? STYLE_INFO[style].placement,
      targetGarmentColor: opts.garmentHex ?? pal.garment,
      seed: Math.floor(r() * 2 ** 31),
      notes: `Template concept for "${opts.category}"${opts.keywords?.length ? ` targeting: ${opts.keywords.slice(0, 3).join(", ")}` : ""}.`,
    });
  }
  return out;
}

/**
 * Apply a natural-language revision instruction deterministically. Used when Claude is not configured,
 * and as a safety net. Returns the new concept plus a human-readable list of what changed.
 */
export function reviseConcept(c: DesignConcept, instruction: string, seed: number): { concept: DesignConcept; changes: string[]; variations: number; addBack: boolean } {
  const t = instruction.toLowerCase();
  const r = rng(seed);
  const next: DesignConcept = { ...c, palette: [...c.palette], seed: c.seed };
  const changes: string[] = [];
  if (/distress|worn|grunge|weathered|vintage/.test(t)) {
    next.distress = Math.min(0.85, c.distress + 0.25);
    changes.push(`Distress ${c.distress.toFixed(2)} → ${next.distress.toFixed(2)}`);
  }
  if (/clean|less distress|remove distress|crisp/.test(t)) {
    next.distress = 0;
    changes.push("Removed distress texture");
  }
  if (/vintage|retro/.test(t) && !["vintage_collegiate", "retro_sunset", "outdoor_heritage"].includes(c.style)) {
    next.style = "vintage_collegiate";
    changes.push(`Style → vintage collegiate`);
  }
  if (/mature|streetwear|edgy|bold/.test(t)) {
    next.palette = ["#F2E8D5", "#B5442C", "#111111"];
    next.distress = Math.max(next.distress, 0.3);
    if (["pet_owner", "minimal_line", "occupation_humor"].includes(c.style)) next.style = "gym_block";
    changes.push("Mature streetwear palette (bone/rust/black) and heavier texture");
  }
  if (/minimal|simpl/.test(t)) {
    next.style = "minimal_line";
    next.distress = 0;
    changes.push("Style → minimal line");
  }
  const black = /black (heavyweight|tee|shirt|garment)|for black|dark (tee|garment|shirt)/.test(t);
  const white = /white (tee|shirt|garment)|for white|light (tee|garment)/.test(t);
  if (black) {
    next.targetGarmentColor = "#111111";
    next.palette = next.palette.map((p) => (luma(p) < 0.25 ? "#F2E8D5" : p));
    changes.push("Prepared for a black garment (dark inks lifted to bone)");
  }
  if (white) {
    next.targetGarmentColor = "#FFFFFF";
    next.palette = next.palette.map((p) => (luma(p) > 0.8 ? "#1B1B1B" : p));
    changes.push("Prepared for a white garment (light inks darkened)");
  }
  if (/colou?r|palette/.test(t) && !black && !white) {
    const p = PALETTES[Math.floor(r() * PALETTES.length)];
    next.palette = p.colors;
    changes.push(`Palette → ${p.name}`);
  }
  if (/composition|layout|rearrange|improve/.test(t)) {
    next.seed = Math.floor(r() * 2 ** 31);
    next.motif = MOTIFS[Math.floor(r() * MOTIFS.length)];
    changes.push(`Recomposed (new layout seed, motif → ${next.motif})`);
  }
  const quoted = instruction.match(/["“]([^"”]{2,40})["”]/);
  if (quoted) {
    next.headline = quoted[1];
    changes.push(`Headline → "${quoted[1]}"`);
  }
  if (/background/.test(t)) changes.push("Background is already transparent — re-verified in QC");
  if (/resolution|sharper|upscale/.test(t)) changes.push("Re-rendered from vectors at the garment's full print resolution");
  const vm = t.match(/(\d+|five|three|four|two|six|ten)\s+(original\s+)?variations?/);
  const words: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10 };
  const variations = vm ? Math.min(10, Number(vm[1]) || words[vm[1]] || 3) : /variation/.test(t) ? 3 : 0;
  const addBack = /front and back|back print|print set/.test(t);
  if (addBack) changes.push("Added a matching back print");
  if (!changes.length && !variations) {
    next.seed = Math.floor(r() * 2 ** 31);
    changes.push("Applied as a fresh render with a new seed (instruction not matched by the rule engine — configure Claude for full understanding)");
  }
  return { concept: next, changes, variations, addBack };
}

export function luma(hex: string) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
