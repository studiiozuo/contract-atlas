// Natural-language campaign → structured research job (rule-based; the Discovery agent can refine
// it with Claude when configured). Pure function.
import { INDUSTRIES, type Campaign } from "../types";

const SYNONYMS: [RegExp, string][] = [
  [/\bai (startups?|companies)\b|\bartificial intelligence\b/i, "AI startups"],
  [/\bsaas\b|\bsoftware[- ]as[- ]a[- ]service\b/i, "SaaS companies"],
  [/\b(record|music) labels?\b/i, "Music labels"],
  [/\b(independent|indie) (recording )?artists?\b|\bmusicians?\b/i, "Independent recording artists"],
  [/\bmarketing agenc(y|ies)\b/i, "Marketing agencies"],
  [/\badvertising agenc(y|ies)\b|\bad agenc(y|ies)\b/i, "Advertising agencies"],
  [/\beducation(al)?\b|\bedtech\b|\be-?learning\b/i, "Educational platforms"],
  [/\bcorporate training\b|\bl&d\b/i, "Corporate training companies"],
  [/\bfintech\b|\bfinancial technology\b/i, "Financial technology companies"],
  [/\bfashion\b|\bapparel\b/i, "Fashion brands"],
  [/\be-?commerce\b|\bdtc\b|\bd2c\b|\bshopify\b/i, "E-commerce brands"],
  [/\bgam(e|ing) (companies|studios?)\b|\bgame developers?\b/i, "Gaming companies"],
  [/\byoutubers?\b|\byoutube creators?\b/i, "YouTube creators"],
  [/\bpodcasts?\b/i, "Podcast networks"],
  [/\bnon-?profits?\b|\bcharit(y|ies)\b/i, "Nonprofit organizations"],
  [/\bcrowdfunding\b|\bkickstarter\b|\bindiegogo\b/i, "Crowdfunding campaigns"],
  [/\bentertainment studios?\b|\bfilm studios?\b/i, "Entertainment studios"],
  [/\btech(nology)? companies\b/i, "Technology companies"],
];
const US_STATES = ["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"];
const PLACES = [...US_STATES, "United States", "USA", "Canada", "United Kingdom", "UK", "London", "Germany", "France", "Australia", "India", "Japan", "Singapore", "Nigeria", "Brazil", "Mexico", "Los Angeles", "San Francisco", "New York City", "Austin", "Atlanta", "Miami", "Chicago", "Toronto", "Berlin", "Lagos", "Europe", "Asia"];

export function parseCampaign(prompt: string, maxCount = 200): Campaign["parsed"] {
  const p = prompt.trim();
  const n = Number(p.match(/\b(\d{1,4})\b/)?.[1] ?? 25);
  const industries = new Set<string>();
  for (const [re, ind] of SYNONYMS) if (re.test(p)) industries.add(ind);
  for (const ind of INDUSTRIES) if (p.toLowerCase().includes(ind.toLowerCase())) industries.add(ind);
  const locations = PLACES.filter((pl) => new RegExp(`\\b${pl.replace(/\./g, "\\.")}\\b`, "i").test(p));
  const requireFunding = /\b(recently )?funded\b|\bseed\b|\bseries [abc]\b|\braised\b|\bventure\b/i.test(p);
  const lacking: string[] = [];
  const lack = p.match(/\b(?:no|without|lack(?:ing)?|missing)\s+(?:an?\s+)?([a-z][a-z\s-]{3,60}?)(?:[.,;]|$)/i);
  if (lack) lacking.push(lack[1].trim());
  const keywords: string[] = [];
  const looking = p.match(/\blooking for ([a-z][a-z\s-]{3,60}?)(?:[.,;]|$)/i);
  if (looking) keywords.push(looking[1].trim());
  for (const k of ["complex products", "animated music videos", "original artist content", "explainer", "10-episode", "educational series", "outsource", "recurring animation"]) if (p.toLowerCase().includes(k)) keywords.push(k);
  const inds = [...industries];
  const loc = locations[0] ?? "";
  const base = inds.length ? inds : ["companies"];
  const queries = base.flatMap((ind) => {
    const noun = ind.replace(/ companies$/, "").replace(/s$/, "");
    const q = [`${noun} company ${loc}`.trim()];
    if (requireFunding) q.push(`${noun} startup raises seed OR "series a" ${loc} ${new Date().getFullYear()}`.trim());
    if (keywords.length) q.push(`${noun} ${keywords[0]} ${loc}`.trim());
    if (/music/i.test(ind)) q.push(`independent record label ${loc} artists roster`.trim());
    if (/agenc/i.test(ind)) q.push(`${noun} agency ${loc} video content clients`.trim());
    return q;
  });
  return { count: Math.max(1, Math.min(maxCount, n)), industries: inds, locations, keywords, requireFunding, lacking, queries: [...new Set(queries)].slice(0, 8) };
}
