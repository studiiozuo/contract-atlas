/**
 * Synthetic demo data. Every record has source "demo", an id starting with "demo-",
 * fictional names and placeholder addresses. Nothing here describes a real business.
 */
import type { Business, BusinessDetails, LatLng, WebsiteCheck } from "./types";
import { getCategory } from "./categories";
import { offset } from "./geo";

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PREFIX = ["Summit", "Golden State", "Pacific", "Ironwood", "Bluebird", "Redline", "Cedar", "Northstar", "Harbor", "Mesa", "Sunset", "Granite", "Silverline", "Oak & Ember", "Brightway", "Canyon", "Lumen", "Copperleaf", "Westside", "Evergreen", "Juniper", "Highland", "Riverbend", "Starlight"];
const SUFFIX: Record<string, string[]> = {
  restaurants: ["Kitchen", "Grill", "Taqueria", "Bistro", "Noodle House", "Diner"],
  coffee: ["Coffee Co.", "Espresso Bar", "Roasters"],
  bakeries: ["Bakery", "Bake Shop", "Pastry Co."],
  bars: ["Tap Room", "Lounge", "Social Club"],
  hotels: ["Inn", "Suites", "Hotel"],
  catering: ["Catering", "Events & Catering"],
  plumbers: ["Plumbing", "Rooter & Plumbing", "Pipe Works"],
  electricians: ["Electric", "Electrical Services"],
  roofers: ["Roofing", "Roof Pros"],
  contractors: ["Builders", "Construction", "Remodeling"],
  landscapers: ["Landscaping", "Lawn & Garden"],
  hvac: ["Heating & Air", "HVAC", "Climate Control"],
  cleaning: ["Cleaning Co.", "Maids", "Janitorial"],
  "auto-repair": ["Auto Repair", "Auto Care", "Garage"],
  dealerships: ["Motors", "Auto Sales"],
  "car-wash": ["Car Wash", "Auto Spa"],
  tires: ["Tire & Wheel", "Tire Center"],
  "auto-body": ["Collision", "Auto Body"],
  barbers: ["Barbershop", "Barber Co."],
  "hair-salons": ["Hair Studio", "Salon"],
  "nail-salons": ["Nail Bar", "Nails & Spa"],
  spas: ["Day Spa", "Wellness Spa"],
  gyms: ["Fitness", "Gym"],
  fitness: ["Pilates", "Training Studio", "Yoga"],
  accountants: ["Accounting", "CPA Group", "Tax & Bookkeeping"],
  lawyers: ["Law Group", "Legal"],
  insurance: ["Insurance Agency", "Insurance Services"],
  "real-estate": ["Realty", "Properties"],
  financial: ["Financial Advisors", "Wealth Partners"],
  clothing: ["Apparel", "Boutique"],
  furniture: ["Furniture", "Home Furnishings"],
  electronics: ["Electronics", "Tech Store"],
  jewelry: ["Jewelers", "Fine Jewelry"],
  wholesalers: ["Wholesale", "Supply Co.", "Distributors"],
  manufacturers: ["Manufacturing", "Fabrication", "Industries"],
  printing: ["Print Shop", "Printing & Signs"],
  dentists: ["Dental", "Family Dentistry"],
  chiropractors: ["Chiropractic"],
  veterinarians: ["Animal Hospital", "Vet Clinic"],
};

export const DEMO_DOMAIN = "example.com";

export function generateDemoTile(opts: {
  center: LatLng;
  radiusM: number;
  categoryId: string;
  tileIndex: number;
  scanId: string;
}): Business[] {
  const cat = getCategory(opts.categoryId);
  const rnd = mulberry32(hash(`${opts.center.lat.toFixed(3)},${opts.center.lng.toFixed(3)}|${opts.categoryId}|${opts.tileIndex}`));
  // Like the real API, at most 20 per request.
  const n = Math.min(20, 5 + Math.floor(rnd() * 11));
  const suffixes = SUFFIX[opts.categoryId] ?? [cat?.label ?? "Business"];
  const out: Business[] = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * opts.radiusM * 0.97;
    const loc = offset(opts.center, Math.cos(a) * d, Math.sin(a) * d);
    const name = `${PREFIX[Math.floor(rnd() * PREFIX.length)]} ${suffixes[Math.floor(rnd() * suffixes.length)]}`;
    const id = `demo-${hash(`${name}|${loc.lat.toFixed(4)}|${loc.lng.toFixed(4)}`).toString(36)}`;
    const hasSite = rnd() > 0.42;
    const hasPhone = rnd() > 0.15;
    const r = rnd();
    const status = r > 0.96 ? "CLOSED_PERMANENTLY" : r > 0.91 ? "CLOSED_TEMPORARILY" : "OPERATIONAL";
    const reviews = Math.floor(rnd() ** 2 * 600);
    out.push({
      id,
      source: "demo",
      name,
      location: loc,
      address: `Demo address · ${100 + Math.floor(rnd() * 9800)} Example Ave`,
      primaryType: cat?.types[0] ?? opts.categoryId,
      primaryTypeLabel: cat?.label.replace(/s$/, "") ?? "Business",
      types: cat?.types ?? [],
      categoryId: opts.categoryId,
      rating: reviews > 0 ? Math.round((3 + rnd() * 2) * 10) / 10 : undefined,
      userRatingCount: reviews,
      website: hasSite ? `https://${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${DEMO_DOMAIN}` : undefined,
      websiteState: hasSite ? "listed" : "not_listed",
      phone: hasPhone ? `(555) 01${Math.floor(rnd() * 10)}-${String(Math.floor(rnd() * 10000)).padStart(4, "0")}` : undefined,
      phoneState: hasPhone ? "listed" : "not_listed",
      ...demoContact(id, name),
      status,
      openNow: status === "OPERATIONAL" ? rnd() > 0.35 : false,
      retrievedAt: new Date().toISOString(),
      method: "demo",
      scanId: opts.scanId,
    });
  }
  return out;
}

const FIRST = ["Maria", "James", "Linh", "Carlos", "Priya", "David", "Aisha", "Tom", "Sofia", "Kevin", "Grace", "Omar", "Elena", "Marcus", "Hana", "Luis"];
const LAST = ["Alvarez", "Chen", "Patel", "Nguyen", "Johnson", "Okafor", "Romero", "Kim", "Fischer", "Singh", "Morales", "Brooks", "Tanaka", "Haddad"];

/** Synthetic owner + email for a demo record. Seeded by the record id (its own stream,
 * so the listing generator's sequence is unchanged). Some are left blank on purpose so
 * the "not listed" states are visible. Emails always use the reserved example.com domain. */
function demoContact(id: string, name: string): Pick<Business, "ownerName" | "email" | "contactSource"> {
  const rnd = mulberry32(hash(`${id}|contact`));
  const first = FIRST[Math.floor(rnd() * FIRST.length)];
  const last = LAST[Math.floor(rnd() * LAST.length)];
  const hasOwner = rnd() > 0.3;
  const hasEmail = rnd() > 0.35;
  if (!hasOwner && !hasEmail) return {};
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const local = hasOwner ? first.toLowerCase() : rnd() > 0.5 ? "info" : "office";
  return {
    ownerName: hasOwner ? `${first} ${last}` : undefined,
    email: hasEmail ? `${local}@${slug}.${DEMO_DOMAIN}` : undefined,
    contactSource: "demo",
  };
}

export function demoDetails(b: Business): BusinessDetails {
  const rnd = mulberry32(hash(b.id));
  const open = 6 + Math.floor(rnd() * 4);
  const close = 17 + Math.floor(rnd() * 5);
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    id: b.id,
    source: "demo",
    name: b.name,
    address: b.address,
    phone: b.phone,
    website: b.website,
    rating: b.rating,
    userRatingCount: b.userRatingCount,
    status: b.status,
    openNow: b.openNow,
    primaryTypeLabel: b.primaryTypeLabel,
    weekdayHours: days.map((d, i) => (i === 6 && rnd() > 0.5 ? `${d}: Closed` : `${d}: ${open}:00 AM – ${close - 12}:00 PM`)),
    retrievedAt: new Date().toISOString(),
  };
}

export function demoWebsiteCheck(url: string): WebsiteCheck {
  const rnd = mulberry32(hash(url));
  const reachable = rnd() > 0.15;
  return {
    url,
    checkedAt: new Date().toISOString(),
    reachable,
    status: reachable ? 200 : undefined,
    https: rnd() > 0.3,
    responseMs: Math.floor(300 + rnd() * 4200),
    hasViewport: rnd() > 0.35,
    hasTitle: true,
    copyrightYear: rnd() > 0.5 ? 2015 + Math.floor(rnd() * 11) : undefined,
    error: reachable ? undefined : "Simulated: connection refused",
    source: "demo",
  };
}
