// Company domain normalization — the dedup key for every lead.
const MULTI_PART_TLDS = new Set(["co.uk", "org.uk", "ac.uk", "com.au", "net.au", "co.nz", "co.jp", "com.br", "co.in", "com.mx", "co.za", "com.sg", "com.hk", "co.kr", "com.tr", "com.cn"]);

/** Returns the registrable domain ("www.shop.acme.co.uk/x" → "acme.co.uk"), or null if not a usable web host. */
export function normalizeDomain(input: string | undefined | null): string | null {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("@") && !s.includes("/")) s = s.split("@").pop()!;
  if (!/^[a-z]+:\/\//.test(s)) s = `https://${s}`;
  let host: string;
  try {
    host = new URL(s).hostname;
  } catch {
    return null;
  }
  host = host.replace(/\.$/, "");
  if (!host.includes(".") || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host === "localhost") return null;
  const parts = host.split(".");
  const last2 = parts.slice(-2).join(".");
  const n = MULTI_PART_TLDS.has(last2) ? 3 : 2;
  return parts.slice(-n).join(".");
}

/** Hosts that are directories, social networks, news or marketplaces — never treated as a company's own site. */
export const NON_COMPANY_DOMAINS = new Set([
  "linkedin.com", "facebook.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "youtube.com", "youtu.be", "reddit.com",
  "wikipedia.org", "crunchbase.com", "pitchbook.com", "bloomberg.com", "forbes.com", "techcrunch.com", "businessinsider.com",
  "medium.com", "substack.com", "github.com", "glassdoor.com", "indeed.com", "ziprecruiter.com", "upwork.com", "fiverr.com",
  "producthunt.com", "g2.com", "capterra.com", "clutch.co", "yelp.com", "google.com", "apple.com", "amazon.com", "wellfound.com",
  "angel.co", "kickstarter.com", "indiegogo.com", "wefunder.com", "republic.com", "startengine.com", "prnewswire.com",
  "businesswire.com", "globenewswire.com", "venturebeat.com", "theverge.com", "wired.com", "cnbc.com", "reuters.com", "nytimes.com",
  "wsj.com", "yahoo.com", "bing.com", "duckduckgo.com", "quora.com", "pinterest.com", "spotify.com", "soundcloud.com", "bandcamp.com",
  "vimeo.com", "behance.net", "dribbble.com", "tracxn.com", "cbinsights.com", "zoominfo.com", "apollo.io", "rocketreach.co",
  "builtin.com", "inc.com", "fastcompany.com", "entrepreneur.com", "sec.gov", "gov.uk", "ycombinator.com", "f6s.com",
]);

export function isCompanyDomain(domain: string | null): domain is string {
  return Boolean(domain) && !NON_COMPANY_DOMAINS.has(domain!) && !domain!.endsWith(".gov") && !domain!.endsWith(".edu");
}

/** Best-effort company name from a search-result title ("Acme — AI video for teams | Home" → "Acme"). */
export function nameFromTitle(title: string, domain: string): string {
  const first = title.split(/\s[|–—\-:·]\s|\s\|\s/)[0]?.trim() ?? "";
  const fromDomain = domain.split(".")[0].replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  if (!first || first.length > 48 || /^(home|welcome|about|the best|top \d+)/i.test(first)) return fromDomain;
  return first;
}
