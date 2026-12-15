import "server-only";
import { z } from "zod";
import { db, newId, nowIso } from "../../db";
import type { BuyingSignal, Campaign, Company, CompetitorReport, Contact, FundingEvent, SocialAudit, WebsiteAudit } from "../../types";
import { activity, getSettings } from "../../services";
import { search, searchProvider, type SearchResult } from "../../integrations/search";
import { scanWebsite, type PageFacts } from "../../integrations/website";
import { channelStats, youtubeConfigured } from "../../integrations/youtube";
import { aiConfigured, structured } from "../../integrations/claude";
import { fence } from "../../security/untrusted";
import { isCompanyDomain, nameFromTitle, normalizeDomain } from "../../domain";
import { classifySignal } from "../../engine/creative";
import { addSource, createLead, rescore } from "../../leads";
import { checked, daysSince, markChecked, pickCompanies, stableId } from "./common";
import type { Handler } from "./index";

const STATE_ABBR: Record<string, string> = { california: "CA", "new york": "NY", texas: "TX", florida: "FL", georgia: "GA", illinois: "IL", washington: "WA", massachusetts: "MA", colorado: "CO", tennessee: "TN", "north carolina": "NC", oregon: "OR", arizona: "AZ", nevada: "NV", utah: "UT", pennsylvania: "PA", ohio: "OH", michigan: "MI", "new jersey": "NJ", virginia: "VA", minnesota: "MN", maryland: "MD" };
const CITY_STATE: Record<string, [string, string]> = { "los angeles": ["Los Angeles", "CA"], "san francisco": ["San Francisco", "CA"], austin: ["Austin", "TX"], atlanta: ["Atlanta", "GA"], miami: ["Miami", "FL"], chicago: ["Chicago", "IL"], "new york city": ["New York", "NY"] };
const COUNTRY_NAMES = ["United States", "Canada", "United Kingdom", "Germany", "France", "Australia", "India", "Japan", "Singapore", "Nigeria", "Brazil", "Mexico"];

function locationFields(loc: string | undefined): Pick<Company, "country" | "state" | "city"> {
  if (!loc) return {};
  const l = loc.toLowerCase();
  if (STATE_ABBR[l]) return { country: "United States", state: STATE_ABBR[l] };
  if (CITY_STATE[l]) return { country: "United States", city: CITY_STATE[l][0], state: CITY_STATE[l][1] };
  if (l === "usa" || l === "united states") return { country: "United States" };
  if (l === "uk" || l === "london") return { country: "United Kingdom", ...(l === "london" ? { city: "London" } : {}) };
  const c = COUNTRY_NAMES.find((x) => x.toLowerCase() === l);
  return c ? { country: c } : {};
}

// ================================================================== 02 Discovery
const discover: Handler = async (input, ctx) => {
  const settings = await getSettings();
  let campaign = typeof input.campaignId === "string" ? await db.get<Campaign>("campaigns", input.campaignId) : null;
  let queries: { q: string; industry: string; location?: string }[] = [];
  let target: number;
  if (campaign) {
    if (campaign.status === "cancelled") return { summary: "Campaign was cancelled" };
    campaign = { ...campaign, status: "running" };
    await db.upsert("campaigns", campaign);
    target = campaign.parsed.count;
    const inds = campaign.parsed.industries.length ? campaign.parsed.industries : ["Technology companies"];
    queries = campaign.parsed.queries.map((q, i) => ({ q, industry: inds.find((ind) => q.toLowerCase().includes(ind.toLowerCase().replace(/ companies$/, "").replace(/s$/, ""))) ?? inds[i % inds.length], location: campaign!.parsed.locations[0] }));
  } else {
    target = input.useTargets ? settings.dailyTargets.discovered : Number(input.count ?? ctx.batchSize);
    const inds = (input.industries as string[] | undefined) ?? settings.discovery.industries;
    const locs = (input.locations as string[] | undefined) ?? settings.discovery.countries;
    const extra = settings.discovery.keywords.join(" ");
    for (const ind of inds) for (const loc of locs.length ? locs : [""]) {
      const noun = ind.replace(/ companies$/, "").replace(/s$/, "");
      queries.push({ q: `${noun} company ${loc} ${extra}`.trim(), industry: ind, location: loc });
      queries.push({ q: `${noun} startup ${loc} launches new product`.trim(), industry: ind, location: loc });
    }
  }
  const maxQueries = Math.min(40, Math.max(4, Math.ceil(target / 4)));
  let created = 0;
  let dupes = 0;
  let used = 0;
  const ids: string[] = [];
  for (const { q, industry, location } of queries) {
    if (created >= target || used >= maxQueries || (await ctx.shouldStop())) break;
    used++;
    let results: SearchResult[] = [];
    try {
      results = (await search("discovery", q, { count: 20, country: location && /united states|usa/i.test(location) ? "US" : undefined })).results;
    } catch (e) {
      ctx.log("warn", `Search failed for "${q}": ${e instanceof Error ? e.message : e}`);
      if (e instanceof Error && /budget|limit/i.test(e.message)) throw e;
      continue;
    }
    for (const r of results) {
      if (created >= target) break;
      const domain = normalizeDomain(r.url);
      if (!isCompanyDomain(domain)) continue;
      const { company, created: isNew } = await createLead({
        name: nameFromTitle(r.title, domain),
        website: `https://${new URL(r.url).hostname}`,
        industry,
        ...locationFields(location),
        description: r.description || undefined,
        descriptionSource: "unverified",
        discoveredBy: campaign ? "campaign" : "discovery",
        campaignId: campaign?.id,
        source: { url: r.url, title: r.title, kind: "search_result" },
      });
      if (isNew) {
        created++;
        ids.push(company.id);
        ctx.created();
      } else dupes++;
    }
  }
  if (campaign) {
    const usage = await db.where<{ id: string; costUsd: number; at: string }>("api_usage", "agentId", "discovery");
    await db.upsert<Campaign>("campaigns", {
      ...campaign, status: "completed", discovered: campaign.discovered + created, duplicates: campaign.duplicates + dupes,
      companyIds: [...campaign.companyIds, ...ids], costUsd: campaign.costUsd + usage.filter((u) => u.at >= ctx.run.startedAt).reduce((s, u) => s + u.costUsd, 0), finishedAt: nowIso(),
    });
  }
  return { summary: `${created} new companies, ${dupes} duplicates skipped, ${used} searches (${searchProvider()})` };
};

// ================================================================== 04 Website intelligence
const InterpretationSchema = z.object({
  businessModel: z.string(),
  products: z.array(z.string()).max(8),
  targetCustomers: z.string(),
  brandIdentity: z.string(),
  marketingQuality: z.string(),
  contentQuality: z.string(),
  productComplexity: z.enum(["low", "medium", "high"]),
  storytellingOpportunities: z.array(z.string()).max(6),
  missingAnimationAssets: z.array(z.string()).max(6),
  opportunityReport: z.string(),
  industry: z.string().nullable(),
  city: z.string().nullable(),
  countryOrState: z.string().nullable(),
});

function rulesInterpretation(pages: PageFacts[], hasVideo: boolean, animation: boolean, hints: string[], social: number): WebsiteAudit["interpretation"] {
  const home = pages[0];
  const missing: string[] = [];
  if (!hasVideo) missing.push("Animated product explainer for the home page");
  if (!social) missing.push("Short-form animated social content");
  if (!animation) missing.push("Recurring animated series / mascot");
  missing.push("Animated customer-story episodes");
  return {
    businessModel: "Not interpreted (add ANTHROPIC_API_KEY for AI analysis)",
    products: home.headings.slice(0, 3),
    targetCustomers: "Unknown",
    brandIdentity: home.title ?? "Unknown",
    marketingQuality: `${home.headings.length} headings, ${pages.reduce((s, p) => s + p.text.split(" ").length, 0)} words across ${pages.length} page(s)`,
    contentQuality: hasVideo ? "Has video content" : "No video content found",
    productComplexity: hints.length >= 4 ? "high" : hints.length >= 2 ? "medium" : "low",
    storytellingOpportunities: home.headings.filter((h) => h.length > 15).slice(0, 3).map((h) => `Turn "${h}" into an animated episode`),
    missingAnimationAssets: missing,
    opportunityReport: `${hasVideo ? "Video is present" : "No video on the site"}${animation ? " and animation is mentioned" : ", no animation found"}. Product complexity signals: ${hints.join(", ") || "none"}.`,
  };
}

const auditWebsites: Handler = async (input, ctx) => {
  const settings = await getSettings();
  const companies = await pickCompanies(input, ctx.batchSize, (c) => !c.demo && (typeof input.companyId === "string" || daysSince(checked(c, "website")) > settings.researchRefreshDays));
  let done = 0;
  let failed = 0;
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    if (c.demo) {
      ctx.log("warn", `${c.name} is a demonstration record — skipped`);
      continue;
    }
    const scan = await scanWebsite(c.website, "website");
    const audit: WebsiteAudit = {
      id: newId("wa_"), companyId: c.id, url: scan.home?.url ?? c.website, fetchedAt: nowIso(), httpStatus: scan.status, robotsAllowed: scan.robotsAllowed,
      title: scan.home?.title, metaDescription: scan.home?.metaDescription, headings: scan.home?.headings ?? [], wordCount: scan.wordCount,
      videoEmbeds: scan.videoEmbeds, hasVideo: scan.videoEmbeds.length > 0, animationMentioned: scan.animationMentioned, socialLinks: scan.socialLinks,
      contactPages: scan.contactPages, teamPages: scan.teamPages, emailsFound: scan.emails, productComplexityHints: scan.complexityHints,
      pagesFetched: scan.pages.map((p) => p.url), error: scan.error,
    };
    let patch: Partial<Company> = {};
    if (scan.ok && scan.home) {
      audit.interpretation = rulesInterpretation(scan.pages, audit.hasVideo, audit.animationMentioned, audit.productComplexityHints, scan.socialLinks.length);
      audit.interpretationBy = "rules";
      if (aiConfigured()) {
        try {
          const { data } = await structured({
            agentId: "website",
            system: "You are the Website Intelligence analyst for an AI-assisted animation studio (2D anime, 3D cartoon, explainers, branded episodic series, music videos). Analyse the company's own public website text and identify animation opportunities. Be specific to this company.",
            prompt: `Company: ${c.name} (${c.domain}), listed industry: ${c.industry}\nVideo embeds found: ${audit.videoEmbeds.length}. Animation mentioned: ${audit.animationMentioned}. Social profiles: ${scan.socialLinks.map((s) => s.platform).join(", ") || "none"}.\n\n${scan.pages.map((p) => fence(p.url, `TITLE: ${p.title ?? ""}\nHEADINGS: ${p.headings.join(" | ")}\nTEXT: ${p.text}`, 6000)).join("\n")}\n\nReturn the analysis. For industry, city and countryOrState return null unless the website states them explicitly.`,
            schema: InterpretationSchema,
          });
          const { industry, city, countryOrState, ...interp } = data;
          audit.interpretation = interp;
          audit.interpretationBy = "ai";
          if (city && !c.city) patch.city = city;
          if (countryOrState && !c.country && !c.state) patch = { ...patch, ...locationFields(countryOrState) };
          void industry;
        } catch (e) {
          ctx.log("warn", `AI interpretation skipped for ${c.name}: ${e instanceof Error ? e.message : e}`);
          if (e instanceof Error && /budget/i.test(e.message)) throw e;
        }
      }
      const merged = [...c.socialLinks];
      for (const s of scan.socialLinks) if (!merged.some((m) => m.platform === s.platform)) merged.push(s);
      patch = {
        ...patch,
        socialLinks: merged,
        animationOpportunity: audit.interpretation?.missingAnimationAssets?.[0] ? `${audit.interpretation.missingAnimationAssets[0]}${audit.interpretationBy === "ai" ? ` — ${audit.interpretation.opportunityReport.slice(0, 220)}` : ""}` : undefined,
        animationOpportunitySource: audit.interpretationBy === "ai" ? "ai_interpretation" : "verified",
        lastVerifiedAt: nowIso(),
        stage: c.stage === "new" ? "researching" : c.stage,
      };
      if (scan.home.metaDescription && c.descriptionSource !== "verified") {
        patch.description = scan.home.metaDescription;
        patch.descriptionSource = "verified";
      }
      await addSource(c.id, audit.url, scan.home.title ?? c.domain, "website", "website");
      done++;
    } else {
      failed++;
      ctx.log("warn", `${c.name}: ${scan.error ?? "unreachable"}`);
    }
    await db.upsert("website_audits", audit);
    ctx.created();
    const fresh = await markChecked(c, "website");
    await db.upsert("companies", { ...fresh, ...patch, updatedAt: nowIso() });
    await rescore(c.id);
  }
  return { summary: `${done} websites analysed, ${failed} unreachable or blocked by robots.txt` };
};

// ================================================================== 05 Social media
const auditSocial: Handler = async (input, ctx) => {
  const companies = await pickCompanies(input, ctx.batchSize, (c) => !c.demo && c.socialLinks.length > 0 && daysSince(checked(c, "social")) > 14);
  let n = 0;
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    for (const link of c.socialLinks) {
      const id = stableId("sa_", c.id, link.platform);
      let row: SocialAudit = { id, companyId: c.id, platform: link.platform, url: link.url, dataSource: "link_only", contentGaps: [], notes: "Public profile link found on the company website. Posting cadence not collected (no approved API access for this platform).", fetchedAt: nowIso() };
      if (link.platform === "youtube" && youtubeConfigured()) {
        try {
          const st = await channelStats(link.url, "social");
          if (st) {
            row = {
              ...row, dataSource: "youtube_api", followers: st.subscribers, totalViews: st.views, postsLast30Days: st.uploadsLast30Days, hasAnimation: st.animationInTitles,
              contentGaps: [...(st.uploadsLast30Days < 2 ? ["Infrequent uploads — a weekly animated series would fill the calendar"] : []), ...(!st.animationInTitles ? ["No animated content in recent uploads"] : [])],
              notes: `YouTube Data API: ${st.videoCount ?? "?"} videos; recent: ${st.recentTitles.slice(0, 3).join(" · ")}`,
            };
          }
        } catch (e) {
          ctx.log("warn", `YouTube lookup failed for ${c.name}: ${e instanceof Error ? e.message : e}`);
        }
      }
      await db.upsert("social_media_audits", row);
      ctx.created();
      n++;
    }
    await markChecked(c, "social");
    await rescore(c.id);
  }
  return { summary: `${n} social profiles recorded for ${companies.length} companies` };
};

// ================================================================== 03 Funding intelligence
const FundingSchema = z.object({
  events: z.array(z.object({
    kind: z.enum(["raised", "offering_target", "launch", "accelerator", "hiring"]),
    round: z.string().nullable(),
    amountUsd: z.number().nullable(),
    announcedOn: z.string().nullable().describe("YYYY-MM-DD or YYYY-MM if stated"),
    investors: z.array(z.string()),
    sourceUrl: z.string(),
    confidence: z.enum(["high", "medium", "low"]),
    summary: z.string(),
  })),
});

function ruleFunding(c: Company, r: SearchResult): Omit<FundingEvent, "id" | "companyId" | "createdAt"> | null {
  const t = `${r.title} ${r.description}`;
  if (!t.toLowerCase().includes(c.name.toLowerCase().split(" ")[0])) return null;
  const crowd = /wefunder|republic|startengine|reg(ulation)? ?cf|reg(ulation)? a\+?|crowdfund|kickstarter|indiegogo/i.test(t + r.url);
  const raisedVerb = /\b(raises|raised|closes|closed|secures|secured|lands|completed)\b/i.test(t);
  const m = t.match(/\$\s?(\d+(?:\.\d+)?)\s?(million|m|billion|b|k|thousand)\b/i);
  const amt = m ? Number(m[1]) * (/^b/i.test(m[2]) ? 1e9 : /^(m|million)$/i.test(m[2]) ? 1e6 : 1e3) : undefined;
  const round = t.match(/\b(pre-seed|seed|series [a-e]|angel round|bridge round)\b/i)?.[1];
  if (/\bhiring\b.*\b(marketing|content|brand|creative)\b|\b(marketing|content|brand|creative)\b.*\b(hiring|job opening)\b/i.test(t)) return { kind: "hiring", sourceUrl: r.url, confidence: "low", provenance: "unverified", summary: r.title };
  if (crowd && !(raisedVerb && /raised \$/i.test(t))) return { kind: "offering_target", amountUsd: amt, sourceUrl: r.url, confidence: "low", provenance: "unverified", summary: `Offering target, not funds raised: ${r.title}` };
  if (raisedVerb && (round || amt)) return { kind: "raised", round: round?.replace(/\b\w/g, (x) => x.toUpperCase()), amountUsd: amt, announcedOn: r.age, sourceUrl: r.url, confidence: amt && round ? "medium" : "low", provenance: "unverified", summary: r.title };
  if (/\blaunch(es|ed)\b/i.test(t)) return { kind: "launch", sourceUrl: r.url, confidence: "low", provenance: "unverified", summary: r.title };
  return null;
}

const researchFunding: Handler = async (input, ctx) => {
  const companies = await pickCompanies(input, ctx.batchSize, (c) => !c.demo && (typeof input.companyId === "string" || daysSince(checked(c, "funding")) > 30));
  let n = 0;
  const year = new Date().getFullYear();
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    const { results } = await search("funding", `"${c.name}" (raises OR funding OR seed OR "series a" OR "series b" OR launches OR hiring marketing) ${year - 1}..${year}`, { count: 10 });
    const relevant = results.filter((r) => `${r.title} ${r.description}`.toLowerCase().includes(c.name.toLowerCase().split(" ")[0]));
    let events: Omit<FundingEvent, "id" | "companyId" | "createdAt">[] = [];
    if (aiConfigured() && relevant.length) {
      try {
        const urls = new Set(relevant.map((r) => r.url));
        const { data } = await structured({
          agentId: "funding",
          system: "You extract funding, offering, launch, accelerator and marketing-hiring events for one company from search snippets. Only report events about this exact company that the snippet states. A crowdfunding or Reg A/Reg CF goal/maximum is kind offering_target, never raised. Use null for unknown amounts and dates.",
          prompt: `Company: ${c.name} (${c.domain})\n\n${relevant.map((r) => fence(r.url, `URL: ${r.url}\nTITLE: ${r.title}\nSNIPPET: ${r.description}\nAGE: ${r.age ?? ""}`, 800)).join("\n")}\n\nEvery sourceUrl must be one of the URLs above.`,
          schema: FundingSchema,
        });
        events = data.events
          .filter((e) => urls.has(e.sourceUrl))
          .map((e) => ({ kind: e.kind, round: e.round ?? undefined, amountUsd: e.amountUsd ?? undefined, announcedOn: e.announcedOn ?? undefined, investors: e.investors, sourceUrl: e.sourceUrl, confidence: e.confidence, provenance: "unverified" as const, summary: e.summary }));
      } catch (err) {
        ctx.log("warn", `AI extraction failed for ${c.name}: ${err instanceof Error ? err.message : err}`);
        if (err instanceof Error && /budget/i.test(err.message)) throw err;
      }
    }
    if (!events.length) events = relevant.map((r) => ruleFunding(c, r)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    for (const e of events.slice(0, 5)) {
      await db.upsert<FundingEvent>("funding_events", { ...e, id: stableId("fe_", c.id, e.sourceUrl, e.kind), companyId: c.id, createdAt: nowIso() });
      await addSource(c.id, e.sourceUrl, e.summary ?? "Funding source", "news", "funding");
      ctx.created();
      n++;
    }
    await markChecked(c, "funding");
    await rescore(c.id);
  }
  return { summary: `${n} funding/launch/hiring events from ${companies.length} companies (all marked unverified until you confirm them)` };
};

// ================================================================== 06 Buying intent
const scanIntent: Handler = async (input, ctx) => {
  const settings = await getSettings();
  const year = new Date().getFullYear();
  const queries = [
    `"request for proposals" animation OR "animated video" ${year}`,
    `"looking for an animation studio" OR "seeking animation studio"`,
    `"RFP" "explainer video" ${year}`,
    `"music video" animation "looking for" animator ${year}`,
    `hiring "content marketing manager" ${settings.discovery.industries[0] ?? "SaaS"} ${year}`,
  ];
  const companies = await pickCompanies(input, Math.min(ctx.batchSize, 10), (c) => !c.demo && daysSince(checked(c, "intent")) > 14 && (c.score ?? 0) >= 50);
  for (const c of companies) queries.push(`"${c.name}" (video OR animation OR "brand campaign" OR "content marketing")`);
  const existingCos = await db.list<Company>("companies");
  let n = 0;
  for (const q of queries) {
    if (await ctx.shouldStop()) break;
    let results: SearchResult[] = [];
    try {
      results = (await search("intent", q, { count: 10, freshness: "pm" })).results;
    } catch (e) {
      if (e instanceof Error && /budget|limit/i.test(e.message)) throw e;
      ctx.log("warn", `Search failed: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    const target = companies.find((c) => q.includes(`"${c.name}"`));
    for (const r of results) {
      const cls = classifySignal(`${r.title} ${r.description}`);
      if (!cls) continue;
      const dom = normalizeDomain(r.url);
      const company = target ?? existingCos.find((c) => c.domain === dom);
      if (target && !`${r.title} ${r.description}`.toLowerCase().includes(target.name.toLowerCase().split(" ")[0])) continue;
      const sig: BuyingSignal = {
        id: stableId("bs_", r.url), companyId: company?.id, kind: cls.kind as BuyingSignal["kind"], classification: cls.classification,
        title: r.title, summary: r.description, evidence: `${r.title} — ${r.description}`.slice(0, 600), sourceUrl: r.url, detectedAt: nowIso(), agentId: "intent",
      };
      if (await db.get("buying_signals", sig.id)) continue;
      await db.upsert("buying_signals", sig);
      ctx.created();
      n++;
      if (company) {
        await addSource(company.id, r.url, r.title, "search_result", "intent");
        await rescore(company.id);
      }
    }
  }
  for (const c of companies) await markChecked(c, "intent");
  return { summary: `${n} new buying signals from ${queries.length} searches` };
};

// ================================================================== 07 Decision-makers
const TITLES = "(?:Co-?Founder(?: & CEO)?|Founder(?: & CEO)?|CEO|Chief Executive Officer|Chief Marketing Officer|CMO|Chief Brand Officer|Creative Director|Head of (?:Marketing|Brand|Content|Growth)|VP,? (?:of )?Marketing|Marketing Director|Director of Marketing|Brand Manager|Content Director|Executive Producer|Managing Director|President|Artist Manager|Owner)";
const NAME = "([A-Z][a-zA-Z'’-]+(?: [A-Z]\\.)? [A-Z][a-zA-Z'’-]+)";
const PersonSchema = z.object({ people: z.array(z.object({ name: z.string(), title: z.string(), email: z.string().nullable(), pageUrl: z.string() })).max(10) });

function roleCategory(title: string): Contact["roleCategory"] {
  if (/ceo|founder|president|owner|managing/i.test(title)) return "executive";
  if (/marketing|brand|growth|cmo/i.test(title)) return "marketing";
  if (/creative|content|producer/i.test(title)) return "creative";
  if (/artist manager/i.test(title)) return "music";
  return "other";
}

function rulePeople(pages: PageFacts[]) {
  const out: { name: string; title: string; pageUrl: string }[] = [];
  for (const p of pages) {
    for (const m of p.text.matchAll(new RegExp(`${NAME}\\s*[,–—|:-]\\s*${TITLES}`, "g"))) out.push({ name: m[1], title: m[0].slice(m[1].length).replace(/^[\s,–—|:-]+/, ""), pageUrl: p.url });
    for (const m of p.text.matchAll(new RegExp(`(${TITLES})\\s*[,–—|:-]?\\s*${NAME}`, "g"))) out.push({ name: m[2], title: m[1], pageUrl: p.url });
  }
  return out.filter((x, i) => out.findIndex((y) => y.name === x.name) === i).slice(0, 8);
}

const researchPeople: Handler = async (input, ctx) => {
  const companies = await pickCompanies(input, ctx.batchSize, (c) => !c.demo && (typeof input.companyId === "string" || daysSince(checked(c, "decision_makers")) > 30) && (c.score ?? 0) >= (typeof input.companyId === "string" ? 0 : 50));
  let n = 0;
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    const scan = await scanWebsite(c.website, "decision_makers", 4);
    if (!scan.ok) {
      ctx.log("warn", `${c.name}: ${scan.error ?? "website unavailable"}`);
      await markChecked(c, "decision_makers");
      continue;
    }
    const allText = scan.pages.map((p) => p.text).join(" ");
    let people: { name: string; title: string; email?: string | null; pageUrl: string }[] = rulePeople(scan.pages);
    if (aiConfigured()) {
      try {
        const { data } = await structured({
          agentId: "decision_makers",
          system: "Extract people named on a company's own website with their job titles. Only include people whose name and title both appear in the text. Include an email only if that exact address appears in the text. Never infer or construct emails.",
          prompt: `Company: ${c.name}\n${scan.pages.map((p) => fence(p.url, p.text, 7000)).join("\n")}\nEmails present on pages: ${scan.emails.map((e) => e.email).join(", ") || "none"}`,
          schema: PersonSchema,
        });
        people = data.people;
      } catch (e) {
        ctx.log("warn", `AI extraction failed for ${c.name}: ${e instanceof Error ? e.message : e}`);
        if (e instanceof Error && /budget/i.test(e.message)) throw e;
      }
    }
    const existing = await db.where<Contact>("contacts", "companyId", c.id);
    const linkedins = scan.pages.flatMap((p) => p.links).filter((l) => /linkedin\.com\/in\//i.test(l));
    for (const person of people) {
      if (!allText.includes(person.name)) continue; // must literally appear on the company's site
      if (!new RegExp(TITLES, "i").test(person.title)) continue; // only decision-maker roles
      const first = person.name.split(" ")[0].toLowerCase();
      const last = person.name.split(" ").slice(-1)[0].toLowerCase();
      const listed = scan.emails.find((e) => (person.email && e.email === person.email.toLowerCase()) || e.email.startsWith(`${first}@`) || e.email.startsWith(`${first}.${last}@`) || e.email.startsWith(`${first[0]}${last}@`));
      const profile = linkedins.find((l) => l.toLowerCase().includes(first) && l.toLowerCase().includes(last));
      const id = stableId("ct_", c.id, person.name.toLowerCase());
      const prev = existing.find((x) => x.id === id);
      await db.upsert<Contact>("contacts", {
        id, companyId: c.id, name: person.name, title: person.title.slice(0, 120), roleCategory: roleCategory(person.title),
        email: listed?.email ?? prev?.email, emailSource: listed?.pageUrl ?? prev?.emailSource, profileUrl: profile ?? prev?.profileUrl,
        contactPageUrl: scan.contactPages[0], source: person.pageUrl, verification: "verified", createdAt: prev?.createdAt ?? nowIso(),
      });
      if (!prev) {
        n++;
        ctx.created();
      }
    }
    const fresh = await markChecked(c, "decision_makers");
    const contacts = await db.where<Contact>("contacts", "companyId", c.id);
    if (contacts.length && ["new", "researching", "qualified"].includes(fresh.stage)) await db.upsert("companies", { ...fresh, stage: "contact_identified", updatedAt: nowIso() });
    await rescore(c.id);
  }
  return { summary: `${n} decision-makers identified from company-published pages` };
};

// ================================================================== 08 Competitors
const CompetitorSchema = z.object({
  competitors: z.array(z.object({ name: z.string(), url: z.string().nullable(), usesAnimation: z.boolean().nullable(), notes: z.string() })).max(6),
  formats: z.array(z.string()).max(6),
  weaknesses: z.array(z.string()).max(6),
  recommendations: z.array(z.string()).max(6),
});

const analyzeCompetitors: Handler = async (input, ctx) => {
  const companies = await pickCompanies(input, ctx.batchSize, (c) => !c.demo && (c.score ?? 0) >= 75 && daysSince(checked(c, "competitor")) > 60);
  let n = 0;
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    const audit = (await db.where<WebsiteAudit>("website_audits", "companyId", c.id)).sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))[0];
    let results: SearchResult[] = [];
    if (searchProvider()) {
      try {
        results = (await search("competitor", `${c.name} competitors alternatives ${c.industry}`, { count: 10 })).results;
      } catch (e) {
        if (e instanceof Error && /budget|limit/i.test(e.message)) throw e;
      }
    }
    const urls = new Set(results.map((r) => r.url));
    const { data } = await structured({
      agentId: "competitor",
      system: "You are the Competitor Intelligence analyst for an animation studio. Identify the prospect's competitors from the search results only, note which use animation if the snippet says so (otherwise null), and recommend how original animation could differentiate the prospect.",
      prompt: `Prospect: ${c.name} (${c.domain}), ${c.industry}\nDescription: ${c.description ?? "unknown"}\nProspect video assets: ${audit?.hasVideo ? "has video" : "no video found"}\n\n${results.map((r) => fence(r.url, `URL: ${r.url}\nTITLE: ${r.title}\nSNIPPET: ${r.description}`, 600)).join("\n") || "No search results available — leave competitors empty."}\n\nEach competitor url must be one of the URLs above or null.`,
      schema: CompetitorSchema,
    });
    const report: CompetitorReport = {
      id: newId("cr_"), companyId: c.id,
      competitors: data.competitors.map((x) => ({ name: x.name, url: x.url && urls.has(x.url) ? x.url : undefined, usesAnimation: x.usesAnimation ?? undefined, notes: x.notes })).filter((x) => x.url || results.some((r) => r.title.includes(x.name))),
      formats: data.formats, weaknesses: data.weaknesses, recommendations: data.recommendations, sources: [...urls], generatedBy: "ai", createdAt: nowIso(),
    };
    await db.upsert("competitor_reports", report);
    await markChecked(c, "competitor");
    ctx.created();
    n++;
    await activity("research", `Competitor report for ${c.name}`, { companyId: c.id, agentId: "competitor" });
  }
  return { summary: `${n} competitor reports` };
};

export const RESEARCH_HANDLERS: Record<string, Record<string, Handler>> = {
  discovery: { discover },
  website: { audit: auditWebsites },
  social: { audit: auditSocial },
  funding: { research: researchFunding },
  intent: { scan: scanIntent },
  decision_makers: { research: researchPeople },
  competitor: { analyze: analyzeCompetitors },
};
