/** Deterministic natural-language parser. Used when no Anthropic key is configured,
 * and as a cross-check of the AI parse. */
import { CATEGORIES } from "../categories";
import { lookupPlace } from "../gazetteer";
import type { Plan } from "./schema";

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, "twenty-five": 25, "twenty five": 25, thirty: 30, half: 0.5,
};

const SYNONYMS: Record<string, string[]> = {
  restaurants: ["restaurant", "restaurants", "eateries", "places to eat", "diners"],
  coffee: ["coffee", "cafe", "cafes", "café", "cafés", "coffee shops"],
  bakeries: ["bakery", "bakeries"],
  bars: ["bar", "bars", "pubs"],
  hotels: ["hotel", "hotels", "motels"],
  catering: ["catering", "caterers"],
  plumbers: ["plumber", "plumbers", "plumbing"],
  electricians: ["electrician", "electricians"],
  roofers: ["roofer", "roofers", "roofing"],
  contractors: ["general contractor", "general contractors", "contractors", "builders"],
  landscapers: ["landscaper", "landscapers", "landscaping", "lawn care"],
  hvac: ["hvac", "heating", "air conditioning"],
  cleaning: ["cleaning", "cleaners", "maid", "janitorial"],
  locksmiths: ["locksmith", "locksmiths"],
  painters: ["painter", "painters"],
  "auto-repair": ["auto repair", "mechanic", "mechanics", "car repair", "auto shops", "auto repair shops"],
  dealerships: ["dealership", "dealerships", "car dealers", "car dealer"],
  "car-wash": ["car wash", "car washes"],
  tires: ["tire", "tires", "tire shops"],
  "auto-body": ["auto body", "body shop", "body shops", "collision"],
  barbers: ["barber", "barbers", "barbershops"],
  "hair-salons": ["hair salon", "hair salons", "salons", "hairdressers"],
  "nail-salons": ["nail salon", "nail salons", "nails"],
  spas: ["spa", "spas", "massage"],
  gyms: ["gym", "gyms"],
  fitness: ["fitness", "fitness centers", "yoga", "pilates"],
  accountants: ["accountant", "accountants", "cpa", "cpas", "bookkeepers"],
  lawyers: ["lawyer", "lawyers", "attorneys", "law firms"],
  insurance: ["insurance"],
  "real-estate": ["real estate", "realtors", "realty"],
  financial: ["financial", "financial advisors", "wealth"],
  clothing: ["clothing", "apparel", "clothes", "boutiques"],
  furniture: ["furniture"],
  electronics: ["electronics"],
  jewelry: ["jewelry", "jewelers", "jewellery"],
  wholesalers: ["wholesaler", "wholesalers", "wholesale", "distributors"],
  manufacturers: ["manufacturer", "manufacturers", "manufacturing", "factories"],
  printing: ["printing", "printers", "print shops"],
  dentists: ["dentist", "dentists", "dental"],
  chiropractors: ["chiropractor", "chiropractors"],
  veterinarians: ["vet", "vets", "veterinarian", "veterinarians", "animal hospital"],
};

function findNumber(s: string): number | null {
  const m = s.match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:mi|mile|miles)\b/);
  if (m) return Number(m[1]);
  for (const [w, n] of Object.entries(NUM_WORDS)) {
    if (new RegExp(`\\b${w}\\s*(?:-|\\s)?(?:mi|mile|miles)\\b`).test(s)) return n;
  }
  return null;
}

export function parseCommand(input: string): Plan {
  const s = ` ${input.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ")} `;
  const notes: string[] = [];

  // Categories — longest synonym first so "auto body" wins over "auto".
  const pairs = Object.entries(SYNONYMS).flatMap(([id, words]) => words.map((w) => ({ id, w })));
  pairs.sort((a, b) => b.w.length - a.w.length);
  const categoryIds: string[] = [];
  let rest = s;
  for (const { id, w } of pairs) {
    const re = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    if (re.test(rest)) {
      if (!categoryIds.includes(id)) categoryIds.push(id);
      rest = rest.replace(re, " ");
    }
  }
  // Label match fallback.
  for (const c of CATEGORIES) if (s.includes(c.label.toLowerCase()) && !categoryIds.includes(c.id)) categoryIds.push(c.id);

  // Location
  let location: Plan["location"] = null;
  if (/\b(near me|my location|around me|nearby|my area|current location)\b/.test(s)) location = { kind: "current", query: null };
  else if (/\b(this area|map center|here|visible area)\b/.test(s)) location = { kind: "map_center", query: null };
  else {
    const m = s.match(/\b(?:in|near|around|at)\s+([a-z][a-z .'-]+?(?:,\s*[a-z]{2})?|\d{5})(?=\s+(?:with|without|that|who|within|and|under|over|having|for)\b|[.?!]|\s*$)/);
    if (m) {
      const q = m[1].trim();
      const known = lookupPlace(q);
      location = { kind: "named", query: known[0]?.label ?? titleCase(q) };
    }
  }

  const radius = findNumber(s);

  const filters: Plan["filters"] = { website: null, phone: null, minRating: null, minReviews: null, openNow: null };
  if (/\b(without|no|missing|lacking)\s+(a\s+)?(listed\s+)?(website|websites|site|web presence)\b/.test(s)) filters.website = "not_listed";
  else if (/\bwith\s+(a\s+)?(listed\s+)?(website|websites)\b/.test(s)) filters.website = "listed";
  if (/\b(with|having)\s+(a\s+)?(publicly\s+)?(listed\s+)?(public\s+)?phone/.test(s)) filters.phone = "listed";
  if (/\b(without|no)\s+(a\s+)?(listed\s+)?phone/.test(s)) filters.phone = "not_listed";
  const star = s.match(/(\d(?:\.\d)?)\s*(?:-|\s)?(?:star|stars|★)/) ?? s.match(/rated\s+(?:at\s+least\s+)?(\d(?:\.\d)?)/);
  if (star) filters.minRating = Math.min(5, Number(star[1]));
  const rev = s.match(/(\d+)\+?\s*reviews/);
  if (rev) filters.minReviews = Number(rev[1]);
  if (/\bopen now\b/.test(s)) filters.openNow = true;

  let intent: Plan["intent"] = "search";
  let campaignName: string | null = null;
  const camp = s.match(/(?:match(?:es|ing)?|for|fit)\s+(?:my\s+)?([a-z0-9 &'-]+?)\s+campaign/);
  if (camp) {
    intent = "campaign";
    campaignName = titleCase(camp[1].trim());
  } else if (/\bcompare\b/.test(s)) intent = "compare";
  else if (!categoryIds.length && !location && !radius && Object.values(filters).some((v) => v != null) && !/\b(find|search|discover|scan|look for|get)\b/.test(s)) {
    // "show only the ones with no website" — refine current results locally, no API call.
    intent = "filter";
  } else if (!categoryIds.length && !location && !radius && !Object.values(filters).some((v) => v != null)) {
    // Treat leftover words as a custom keyword search, e.g. "find taco trucks in Chino".
    const kw = s.replace(/\b(find|show|me|discover|search|for|all|the|please|list|get|businesses|in|near|around|within)\b/g, " ").trim();
    if (kw.length >= 3) notes.push(`No library category matched; using keyword "${kw}".`);
    else intent = "unknown";
  }

  const customKeywords: string[] = [];
  if (intent === "search" && !categoryIds.length) {
    const m = s.match(/\b(?:find|show(?: me)?|discover|search for|list|get)\s+(?:all\s+)?(?:the\s+)?([a-z][a-z &'-]{2,40}?)(?=\s+(?:in|near|around|within|with|without|that)\b|\s*$)/);
    const kw = m?.[1]?.replace(/\b(businesses|business|places|shops|only|ones|those|them|results|me)\b/g, "").replace(/\s+/g, " ").trim();
    if (kw && kw.length >= 3 && !/^(4|\d)/.test(kw)) customKeywords.push(kw);
  }

  const parts = intent === "filter" ? ["Filter the results on screen (no new search, no API cost)"] : [
    intent === "compare" ? "Compare categories" : intent === "campaign" ? `Apply campaign "${campaignName}"` : "Search",
    categoryIds.length ? CATEGORIES.filter((c) => categoryIds.includes(c.id)).map((c) => c.label).join(", ") : customKeywords.length ? `keyword "${customKeywords[0]}"` : "current categories",
    location ? (location.kind === "named" ? `in ${location.query}` : location.kind === "current" ? "near your location" : "around the map centre") : "at the current search centre",
    radius ? `within ${radius} mi` : "",
  ].filter(Boolean);
  return {
    intent,
    location,
    categoryIds: categoryIds.slice(0, 8),
    customKeywords,
    radiusMiles: radius ? Math.min(30, Math.max(0.5, radius)) : null,
    filters,
    campaignName,
    explanation: [parts.join(" "), ...notes].join(". "),
  };
}

function titleCase(s: string) {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Ca|Ny|Tx|Fl|Az|Nv|Wa|Or|Co|Il|Ga|Dc|Ma|Pa|Nc|Tn|Mi|Mn|Ut)\b/g, (m) => m.toUpperCase());
}
