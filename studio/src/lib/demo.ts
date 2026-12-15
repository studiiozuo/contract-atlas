import "server-only";
// Demonstration data. Every record is fictional, flagged `demo: true`, uses reserved `.example`
// domains (which can never belong to a real company), is labelled "DEMO" in the UI, is excluded
// from real metrics by default, and can never pass outreach compliance.
import { db, newId, nowIso } from "./db";
import { TABLE_NAMES } from "./db/tables";
import { PORTFOLIO_CATEGORIES, type Communication, type Company, type Contact, type Contract, type FollowUp, type FundingEvent, type BuyingSignal, type OperatingExpense, type Payment, type PipelineStage, type PortfolioProject, type ProductionProject, type SocialAudit, type WebsiteAudit } from "./types";
import { createLead, rescore } from "./leads";
import { generateConcepts, matchFor, createProposal, draftOutreach } from "./agents/handlers/sales";
import { activity, setStage } from "./services";

const D = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();

const COMPANIES: { name: string; industry: string; city?: string; state?: string; country: string; desc: string; video: boolean; anim: boolean; hints: string[]; funding?: [string, number]; signal?: ["confirmed" | "speculative", string]; contact?: [string, string, boolean]; stage: PipelineStage; social?: number }[] = [
  { name: "Novaflux AI", industry: "AI startups", city: "San Francisco", state: "CA", country: "United States", desc: "Agent platform that automates finance back-office workflows.", video: false, anim: false, hints: ["platform", "api", "workflow", "automation"], funding: ["Series A", 14_000_000], signal: ["speculative", "Hiring a Head of Content Marketing"], contact: ["Maya Ortiz", "Co-Founder & CEO", true], stage: "outreach_drafted", social: 6 },
  { name: "Lumen Ledger", industry: "Financial technology companies", city: "New York", state: "NY", country: "United States", desc: "Compliance analytics API for community banks.", video: true, anim: false, hints: ["api", "compliance", "analytics"], funding: ["Seed", 3_500_000], contact: ["Daniel Price", "CMO", true], stage: "contacted", social: 3 },
  { name: "Brightpath Learning", industry: "Educational platforms", city: "Austin", state: "TX", country: "United States", desc: "K-8 science curriculum platform used in 400 schools.", video: true, anim: false, hints: ["platform", "analytics"], signal: ["confirmed", "RFP: animated science lesson series (12 episodes)"], contact: ["Priya Natarajan", "Head of Content", true], stage: "proposal_sent", social: 8 },
  { name: "Velvet Static Records", industry: "Music labels", city: "Atlanta", state: "GA", country: "United States", desc: "Independent hip-hop and R&B label with 14 artists.", video: true, anim: false, hints: [], signal: ["speculative", "Announced three album releases for next quarter"], contact: ["Jordan Ellis", "Founder", false], stage: "meeting_booked", social: 12 },
  { name: "Orbital Kitchen", industry: "E-commerce brands", city: "Los Angeles", state: "CA", country: "United States", desc: "Direct-to-consumer smart cookware brand.", video: true, anim: true, hints: [], contact: ["Sam Lee", "Brand Manager", true], stage: "contract_signed", social: 10 },
  { name: "Pixel Harbor Games", industry: "Gaming companies", city: "Toronto", country: "Canada", desc: "Indie studio building a mythology-inspired RPG.", video: true, anim: false, hints: ["platform"], funding: ["Seed", 2_000_000], contact: ["Aiko Tanaka", "Creative Director", false], stage: "qualified", social: 5 },
  { name: "Clearwave Health Training", industry: "Corporate training companies", city: "Chicago", state: "IL", country: "United States", desc: "Compliance training for hospital staff.", video: false, anim: false, hints: ["compliance", "enterprise"], contact: ["Rachel Green", "Director of Marketing", true], stage: "responded", social: 1 },
  { name: "Stackline Agency", industry: "Marketing agencies", city: "Miami", state: "FL", country: "United States", desc: "Performance marketing agency for SaaS brands.", video: true, anim: false, hints: ["analytics"], signal: ["speculative", "Looking for white-label video partners"], contact: ["Chris Vega", "Agency Owner", true], stage: "negotiating", social: 9 },
  { name: "Greenroot Foundation", industry: "Nonprofit organizations", city: "Denver", state: "CO", country: "United States", desc: "Nonprofit funding urban tree planting.", video: false, anim: false, hints: [], stage: "researching", social: 2 },
  { name: "Quantica Cloud", industry: "SaaS companies", city: "Seattle", state: "WA", country: "United States", desc: "Data pipeline observability for engineering teams.", video: false, anim: false, hints: ["platform", "data pipeline", "infrastructure", "integration"], funding: ["Series B", 32_000_000], signal: ["confirmed", "Seeking an animation studio for product launch explainer"], contact: ["Elena Petrov", "VP Marketing", true], stage: "qualified", social: 4 },
  { name: "Mosaic Threads", industry: "Fashion brands", city: "London", country: "United Kingdom", desc: "Sustainable streetwear label.", video: true, anim: false, hints: [], stage: "new", social: 7 },
  { name: "Deepnote Podcasts", industry: "Podcast networks", city: "Brooklyn", state: "NY", country: "United States", desc: "Network of 20 business-interview podcasts.", video: true, anim: false, hints: [], contact: ["Marcus Hill", "Executive Producer", false], stage: "contact_identified", social: 11 },
  { name: "Kinetiq Robotics", industry: "Technology companies", city: "Boston", state: "MA", country: "United States", desc: "Warehouse robotics with complex fleet software.", video: true, anim: false, hints: ["platform", "automation", "integration", "enterprise"], funding: ["Series A", 9_000_000], stage: "qualified", social: 2 },
  { name: "Sunlit Studios Academy", industry: "Educational platforms", city: "Lagos", country: "Nigeria", desc: "Online coding bootcamp for African creators.", video: true, anim: false, hints: ["platform"], stage: "new", social: 6 },
  { name: "Ember & Oak Coffee", industry: "E-commerce brands", city: "Nashville", state: "TN", country: "United States", desc: "Subscription coffee roaster.", video: false, anim: false, hints: [], stage: "closed_lost", social: 3 },
  { name: "Tidepool Crowdfund Speaker", industry: "Crowdfunding campaigns", city: "San Diego", state: "CA", country: "United States", desc: "Waterproof speaker in a Reg CF offering.", video: true, anim: false, hints: [], funding: ["Reg CF target", 1_200_000], stage: "researching", social: 1 },
  { name: "Nova Rae (artist)", industry: "Independent recording artists", city: "Los Angeles", state: "CA", country: "United States", desc: "Independent synth-pop artist with a growing fanbase.", video: true, anim: false, hints: [], signal: ["speculative", "Teasing a concept album with visual story"], stage: "qualified", social: 14 },
  { name: "Atlas Pay", industry: "Financial technology companies", city: "Singapore", country: "Singapore", desc: "Cross-border payouts API for marketplaces.", video: false, anim: false, hints: ["api", "compliance", "platform"], funding: ["Series A", 18_000_000], contact: ["Wei Lin", "Head of Brand", true], stage: "qualified", social: 3 },
];

export async function loadDemo() {
  // Portfolio: one demonstration project per category (replace with your real work)
  const portfolio: PortfolioProject[] = PORTFOLIO_CATEGORIES.map((cat, i) => ({
    id: `pf_demo_${i}`, title: `${cat} — sample reel (DEMO)`, category: cat, description: `Placeholder demonstration entry for ${cat.toLowerCase()}. Replace with your real project, video and thumbnail.`,
    tags: cat.toLowerCase().split(" "), industries: [], styles: [/anime/i.test(cat) ? "2D anime" : /cinematic/i.test(cat) ? "3D" : "2D"], kind: "demonstration", createdAt: nowIso(), demo: true,
  }));
  await db.upsertMany("portfolio_projects", portfolio);
  let k = 0;
  for (const d of COMPANIES) {
    k++;
    const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "");
    const { company } = await createLead({ name: d.name, website: `https://${slug}.example`, industry: d.industry, city: d.city, state: d.state, country: d.country, description: d.desc, descriptionSource: "demo", discoveredBy: "demo", demo: true });
    await db.upsert<Company>("companies", { ...company, discoveredAt: D(28 - k), socialLinks: [{ platform: "youtube", url: `https://youtube.com/@${slug}` }, { platform: "instagram", url: `https://instagram.com/${slug}` }] });
    const audit: WebsiteAudit = {
      id: `wa_demo_${k}`, companyId: company.id, url: company.website, fetchedAt: D(1), httpStatus: 200, robotsAllowed: true, title: `${d.name} (DEMO)`, metaDescription: d.desc,
      headings: [`${d.desc}`, "How it works", "Customers", "Pricing", "About us"], wordCount: 900, videoEmbeds: d.video ? ["https://video.example/embed"] : [], hasVideo: d.video,
      animationMentioned: d.anim, socialLinks: [], contactPages: [`${company.website}/contact`], teamPages: [`${company.website}/about`], emailsFound: [], productComplexityHints: d.hints, pagesFetched: [company.website],
      interpretation: { businessModel: "DEMO interpretation", products: d.hints.length ? ["Core platform", "API"] : ["Core product"], targetCustomers: "Fictional customers", brandIdentity: "Fictional brand", marketingQuality: "Demo", contentQuality: d.video ? "Has video" : "No video", productComplexity: d.hints.length >= 3 ? "high" : "medium", storytellingOpportunities: ["Founder origin story", "Customer transformation"], missingAnimationAssets: d.video ? ["Recurring animated series"] : ["Animated product explainer for the home page"], opportunityReport: "Demonstration record." },
      interpretationBy: "rules", demo: true,
    };
    await db.upsert("website_audits", audit);
    await db.upsert<SocialAudit>("social_media_audits", { id: `sa_demo_${k}`, companyId: company.id, platform: "youtube", url: `https://youtube.com/@${slug}`, dataSource: "demo", postsLast30Days: d.social, hasAnimation: d.anim, contentGaps: d.anim ? [] : ["No animated content"], notes: "Demonstration data", fetchedAt: D(1), demo: true });
    if (d.funding) {
      const target = /target/i.test(d.funding[0]);
      await db.upsert<FundingEvent>("funding_events", { id: `fe_demo_${k}`, companyId: company.id, kind: target ? "offering_target" : "raised", round: d.funding[0], amountUsd: d.funding[1], announcedOn: D(40 + k).slice(0, 10), sourceUrl: `https://news.example/${slug}-funding`, confidence: "high", provenance: "demo", summary: `${d.name} ${target ? "offering target" : `raised ${d.funding[0]}`} (DEMO)`, demo: true, createdAt: nowIso() });
    }
    if (d.signal) await db.upsert<BuyingSignal>("buying_signals", { id: `bs_demo_${k}`, companyId: company.id, kind: d.signal[0] === "confirmed" ? "rfp" : "campaign", classification: d.signal[0], title: `${d.signal[1]} (DEMO)`, summary: d.signal[1], evidence: "Demonstration record", sourceUrl: `https://signals.example/${slug}`, detectedAt: D(k % 9), agentId: "demo", demo: true });
    if (d.contact) {
      const [name, title, hasEmail] = d.contact;
      await db.upsert<Contact>("contacts", { id: `ct_demo_${k}`, companyId: company.id, name, title, roleCategory: /ceo|founder|owner/i.test(title) ? "executive" : "marketing", email: hasEmail ? `${name.split(" ")[0].toLowerCase()}@${slug}.example` : undefined, emailSource: hasEmail ? `${company.website}/about` : undefined, contactPageUrl: `${company.website}/contact`, source: `${company.website}/about`, verification: "verified", demo: true, createdAt: nowIso() });
    }
    await rescore(company.id);
  }
  const cos = (await db.list<Company>("companies")).filter((c) => c.demo);
  for (const c of cos) {
    const d = COMPANIES.find((x) => x.name === c.name)!;
    if ((c.score ?? 0) >= 70 || ["proposal_sent", "negotiating", "contract_signed", "meeting_booked", "responded"].includes(d.stage)) await generateConcepts(c.id);
    await matchFor(c.id);
    if (["proposal_sent", "negotiating", "contract_signed"].includes(d.stage)) await createProposal(c.id);
    if (d.stage === "outreach_drafted") await draftOutreach(c.id);
    if (["contacted", "responded", "meeting_booked", "proposal_sent", "negotiating", "contract_signed"].includes(d.stage)) {
      await db.upsert<Communication>("communication_history", { id: newId("cm_"), companyId: c.id, direction: "outbound", channel: "email", summary: "Short introduction sent (DEMO)", outcome: "sent", at: D(10), demo: true });
      if (d.stage !== "contacted") await db.upsert<Communication>("communication_history", { id: newId("cm_"), companyId: c.id, direction: "inbound", channel: "email", summary: "Replied: interested, asked for samples (DEMO)", outcome: d.stage === "responded" ? "responded" : "meeting", at: D(7), demo: true });
      if (d.stage === "contacted") await db.upsert<FollowUp>("follow_ups", { id: newId("fu_"), companyId: c.id, dueAt: D(-2), note: "Follow-up with pilot offer (DEMO)", status: "scheduled", auto: true, createdAt: nowIso(), demo: true });
    }
    if (d.stage !== c.stage) await setStage(c.id, d.stage);
  }
  // Revenue: one signed client with a payment and a production project, plus a few expenses
  const won = cos.find((c) => c.name === "Orbital Kitchen");
  if (won) {
    const contract: Contract = { id: "kt_demo_1", companyId: won.id, title: "Orbital Kitchen — Season (DEMO)", valueUsd: 2000, recurringMonthlyUsd: 667, signedOn: D(20).slice(0, 10), status: "active", demo: true };
    await db.upsert("contracts", contract);
    await db.upsert<Payment>("payments", { id: "pay_demo_1", contractId: contract.id, companyId: won.id, amountUsd: 1000, receivedOn: D(20).slice(0, 10), note: "50% deposit (DEMO)", demo: true });
    await db.upsert<Payment>("payments", { id: "pay_demo_2", contractId: contract.id, companyId: won.id, amountUsd: 1000, receivedOn: D(3).slice(0, 10), note: "Final 50% (DEMO)", demo: true });
    await db.upsert<ProductionProject>("production_projects", { id: "pp_demo_1", contractId: contract.id, companyId: won.id, title: "Kitchen Chronicles S1 (DEMO)", episodes: 10, status: "in_production", dueOn: D(-14).slice(0, 10), costUsd: 650, demo: true });
    await setStage(won.id, "production_started");
  }
  await db.upsertMany<OperatingExpense>("operating_expenses", [
    { id: "ox_demo_1", category: "ai_tools", description: "OpenArt subscription (DEMO)", amountUsd: 29, incurredOn: D(5).slice(0, 10), recurring: true, demo: true },
    { id: "ox_demo_2", category: "infrastructure", description: "Hosting (DEMO)", amountUsd: 0, incurredOn: D(5).slice(0, 10), recurring: true, demo: true },
  ]);
  await activity("system", `Loaded demonstration data (${COMPANIES.length} fictional companies)`);
}

/** Removes every demo-flagged record from every table. */
export async function clearDemo() {
  let n = 0;
  for (const t of TABLE_NAMES) {
    const rows = await db.list<{ id: string; demo?: boolean; companyId?: string }>(t);
    const demoCos = new Set((await db.list<Company>("companies")).filter((c) => c.demo).map((c) => c.id));
    for (const r of rows) {
      if (r.demo || (r.companyId && demoCos.has(r.companyId)) || (t === "sales_pipeline" && demoCos.has(r.id)) || (t === "lead_scores" && demoCos.has(r.id))) {
        if (t === "companies") continue;
        await db.remove(t, r.id);
        n++;
      }
    }
  }
  for (const c of (await db.list<Company>("companies")).filter((c) => c.demo)) {
    await db.remove("companies", c.id);
    n++;
  }
  await activity("system", `Removed ${n} demonstration records`);
  return n;
}

export async function hasDemo() {
  return (await db.list<Company>("companies")).some((c) => c.demo);
}
