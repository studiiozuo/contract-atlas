/**
 * Category library.
 *
 * `types` are Google Places API (New) Table A identifiers, usable in Nearby Search
 * `includedTypes`. Categories without a reliable official type use a scoped Text Search
 * (`text`), and the UI labels them as such. If Google rejects a type at runtime the
 * server falls back to text search automatically and reports it.
 */

export type CategoryMethod = "type" | "text";

export type Category = {
  id: string;
  label: string;
  group: string;
  method: CategoryMethod;
  types: string[];
  /** Text Search query when method is "text" (or as the fallback). */
  text: string;
  color: string;
  /** Optional finer place types for the subcategory selector. */
  subtypes?: { type: string; label: string }[];
};

export const GROUPS: { id: string; label: string; color: string }[] = [
  { id: "food", label: "Food & hospitality", color: "#F59E0B" },
  { id: "home", label: "Home services", color: "#22C55E" },
  { id: "auto", label: "Automotive", color: "#38BDF8" },
  { id: "beauty", label: "Beauty & wellness", color: "#F472B6" },
  { id: "pro", label: "Professional services", color: "#A78BFA" },
  { id: "retail", label: "Retail & wholesale", color: "#2DD4BF" },
  { id: "health", label: "Health", color: "#FB7185" },
  { id: "custom", label: "Custom keywords", color: "#E2E8F0" },
];

const c = (
  id: string,
  label: string,
  group: string,
  method: CategoryMethod,
  types: string[],
  text: string,
  subtypes?: Category["subtypes"],
): Category => ({
  id,
  label,
  group,
  method,
  types,
  text,
  color: GROUPS.find((g) => g.id === group)!.color,
  subtypes,
});

export const CATEGORIES: Category[] = [
  // Food and hospitality
  c("restaurants", "Restaurants", "food", "type", ["restaurant"], "restaurants", [
    { type: "american_restaurant", label: "American" },
    { type: "mexican_restaurant", label: "Mexican" },
    { type: "italian_restaurant", label: "Italian" },
    { type: "chinese_restaurant", label: "Chinese" },
    { type: "pizza_restaurant", label: "Pizza" },
    { type: "fast_food_restaurant", label: "Fast food" },
  ]),
  c("coffee", "Coffee shops", "food", "type", ["coffee_shop", "cafe"], "coffee shops"),
  c("bakeries", "Bakeries", "food", "type", ["bakery"], "bakeries"),
  c("bars", "Bars", "food", "type", ["bar"], "bars"),
  c("hotels", "Hotels", "food", "type", ["hotel", "motel"], "hotels"),
  c("catering", "Catering", "food", "text", [], "catering services"),
  // Home services
  c("plumbers", "Plumbers", "home", "type", ["plumber"], "plumbers"),
  c("electricians", "Electricians", "home", "type", ["electrician"], "electricians"),
  c("roofers", "Roofers", "home", "type", ["roofing_contractor"], "roofing contractors"),
  c("contractors", "General contractors", "home", "text", [], "general contractors"),
  c("landscapers", "Landscapers", "home", "text", [], "landscaping services"),
  c("hvac", "HVAC companies", "home", "text", [], "HVAC heating and air conditioning contractors"),
  c("cleaning", "Cleaning services", "home", "text", [], "house cleaning services"),
  c("locksmiths", "Locksmiths", "home", "type", ["locksmith"], "locksmiths"),
  c("painters", "Painters", "home", "type", ["painter"], "painting contractors"),
  // Automotive
  c("auto-repair", "Auto repair", "auto", "type", ["car_repair"], "auto repair shops"),
  c("dealerships", "Car dealerships", "auto", "type", ["car_dealer"], "car dealerships"),
  c("car-wash", "Car washes", "auto", "type", ["car_wash"], "car washes"),
  c("tires", "Tire shops", "auto", "text", [], "tire shops"),
  c("auto-body", "Auto body shops", "auto", "text", [], "auto body collision repair shops"),
  // Beauty and wellness
  c("barbers", "Barbers", "beauty", "type", ["barber_shop"], "barber shops"),
  c("hair-salons", "Hair salons", "beauty", "type", ["hair_salon", "hair_care"], "hair salons"),
  c("nail-salons", "Nail salons", "beauty", "type", ["nail_salon"], "nail salons"),
  c("spas", "Spas", "beauty", "type", ["spa", "massage"], "day spas"),
  c("gyms", "Gyms", "beauty", "type", ["gym"], "gyms"),
  c("fitness", "Fitness centers", "beauty", "type", ["fitness_center", "yoga_studio"], "fitness studios"),
  // Professional services
  c("accountants", "Accountants", "pro", "type", ["accounting"], "accountants CPA"),
  c("lawyers", "Lawyers", "pro", "type", ["lawyer"], "law firms"),
  c("insurance", "Insurance agencies", "pro", "type", ["insurance_agency"], "insurance agencies"),
  c("real-estate", "Real estate agencies", "pro", "type", ["real_estate_agency"], "real estate agencies"),
  c("financial", "Financial services", "pro", "text", [], "financial advisors and financial services"),
  // Retail and wholesale
  c("clothing", "Clothing stores", "retail", "type", ["clothing_store"], "clothing stores"),
  c("furniture", "Furniture stores", "retail", "type", ["furniture_store"], "furniture stores"),
  c("electronics", "Electronics stores", "retail", "type", ["electronics_store"], "electronics stores"),
  c("jewelry", "Jewelry stores", "retail", "type", ["jewelry_store"], "jewelry stores"),
  c("wholesalers", "Wholesalers", "retail", "type", ["wholesaler"], "wholesalers"),
  c("manufacturers", "Manufacturers", "retail", "text", [], "manufacturers"),
  c("printing", "Printing companies", "retail", "text", [], "printing companies print shops"),
  // Health
  c("dentists", "Dentists", "health", "type", ["dentist", "dental_clinic"], "dentists"),
  c("chiropractors", "Chiropractors", "health", "type", ["chiropractor"], "chiropractors"),
  c("veterinarians", "Veterinarians", "health", "type", ["veterinary_care"], "veterinarians"),
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((cat) => [cat.id, cat]));

export function customCategory(keyword: string): Category {
  const clean = keyword.trim().slice(0, 60);
  return {
    id: `custom:${clean.toLowerCase()}`,
    label: clean,
    group: "custom",
    method: "text",
    types: [],
    text: clean,
    color: "#E2E8F0",
  };
}

export function getCategory(id: string): Category | undefined {
  if (id.startsWith("custom:")) return customCategory(id.slice(7));
  return CATEGORY_BY_ID.get(id);
}

/** Map a set of Google place types to the best category in the library. */
export function categorize(types: string[], primaryType?: string, hint?: string): { id?: string; ambiguous: boolean } {
  if (hint && getCategory(hint)) {
    // Search was scoped to one category; still flag if the types disagree.
    const cat = getCategory(hint)!;
    const agrees = cat.method === "text" || cat.types.some((t) => types.includes(t) || t === primaryType);
    return { id: hint, ambiguous: !agrees };
  }
  const matches = CATEGORIES.filter((cat) => cat.types.some((t) => t === primaryType || types.includes(t)));
  if (matches.length === 0) return { ambiguous: true };
  const exact = matches.find((cat) => primaryType && cat.types.includes(primaryType));
  return { id: (exact ?? matches[0]).id, ambiguous: !exact && matches.length > 1 };
}

export const PRESETS: { id: string; label: string; categoryIds: string[] }[] = [
  { id: "trades", label: "Home trades", categoryIds: ["plumbers", "electricians", "roofers", "hvac"] },
  { id: "food", label: "Restaurants & cafés", categoryIds: ["restaurants", "coffee", "bakeries"] },
  { id: "auto", label: "Automotive", categoryIds: ["auto-repair", "auto-body", "tires"] },
  { id: "beauty", label: "Salons & barbers", categoryIds: ["barbers", "hair-salons", "nail-salons"] },
  { id: "pro", label: "Professional", categoryIds: ["accountants", "lawyers", "insurance"] },
  { id: "wholesale", label: "Wholesale & mfg", categoryIds: ["wholesalers", "manufacturers", "printing"] },
];

/** Human label for a raw Google type id: "car_repair" → "Car repair". */
export function typeLabel(type?: string): string | undefined {
  if (!type) return undefined;
  const s = type.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
