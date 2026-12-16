/**
 * Seed data for local development. Every company is fictional and uses the reserved
 * ".example" TLD, so no real business or inbox can be contacted by accident.
 * Re-running is safe: it wipes the tables first.
 */
import { prisma } from "./client.js";
import type { CompanyStatus, MessageStatus, MessageType } from "./generated/prisma/client.js";
import type { ScoreBreakdown } from "./types.js";

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

type SeedLead = {
  name: string;
  domain: string;
  industry: string;
  location: string;
  size: string;
  status: CompanyStatus;
  statusReason?: string;
  ageDays: number;
  contact?: { name: string; role: string; email: string; confidence: number };
  research?: {
    summary: string;
    hasVideo: boolean;
    videoNotes: string;
    embeds?: { provider: "youtube" | "vimeo" | "wistia" | "html5"; url: string }[];
    social: Record<string, string>;
    triggers: { type: "product_launch" | "funding" | "hiring_marketers" | "rebrand" | "expansion"; detail: string }[];
    pains: string[];
  };
  score?: { b: [number, number, number, number, number]; reasoning: string };
  messages?: { type: MessageType; status: MessageStatus; subject: string; body: string; sentDaysAgo?: number; reply?: string }[];
};

const leads: SeedLead[] = [
  {
    name: "Ledgerline", domain: "ledgerline.example", industry: "B2B SaaS (fintech)", location: "Austin, TX",
    size: "11-50", status: "qualified", ageDays: 3,
    contact: { name: "Priya Raman", role: "Head of Marketing", email: "marketing@ledgerline.example", confidence: 92 },
    research: {
      summary: "Accounts-payable automation for mid-market finance teams. Homepage explains the product with static screenshots and a long feature list.",
      hasVideo: false, videoNotes: "No product video anywhere on the site.",
      social: { linkedin: "https://www.linkedin.com/company/ledgerline-example" },
      triggers: [{ type: "funding", detail: "Announced a $12M Series A on their blog last month." }],
      pains: ["Complex workflow explained only in text", "New funding implies a marketing push"],
    },
    score: { b: [25, 25, 15, 15, 8], reasoning: "Strong SaaS fit, no video at all, fresh Series A, named marketing lead with a verified role inbox." },
    messages: [
      { type: "initial", status: "draft", subject: "A 60-second explainer for Ledgerline's AP flow",
        body: "Hi Priya,\n\nCongrats on the Series A. Your homepage walks through invoice capture → approval → payment in screenshots; a 60-second 2D explainer could show that whole flow in one pass.\n\nIdea: an invoice that \"travels\" through Ledgerline, picking up approvals as it goes.\n\nRecent work: {{portfolioUrl}}\n\nWorth a quick look?\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? Reply \"unsubscribe\" or use {{unsubscribeUrl}}." },
    ],
  },
  {
    name: "Verdant Bottle Co.", domain: "verdantbottle.example", industry: "DTC consumer goods", location: "Portland, OR",
    size: "11-50", status: "contacted", ageDays: 12,
    contact: { name: "Marcus Hale", role: "Brand Manager", email: "hello@verdantbottle.example", confidence: 85 },
    research: {
      summary: "Refillable cleaning products sold direct and via subscription. Strong Instagram, weak product pages.",
      hasVideo: true, videoNotes: "One phone-shot unboxing on the homepage; low light, no captions.",
      embeds: [{ provider: "html5", url: "https://verdantbottle.example/media/unboxing.mp4" }],
      social: { instagram: "https://instagram.com/verdantbottle.example", tiktok: "https://tiktok.com/@verdantbottle.example" },
      triggers: [{ type: "product_launch", detail: "New laundry refill line launching next quarter." }],
      pains: ["Refill concept needs explaining", "Needs short-form social ads"],
    },
    score: { b: [22, 15, 12, 15, 8], reasoning: "DTC brand with a launch coming and only amateur video. Social-ad angle is clear." },
    messages: [
      { type: "initial", status: "sent", sentDaysAgo: 5, subject: "Animated ads for the laundry refill launch",
        body: "Hi Marcus,\n\nSaw the laundry refill line is on the way. A set of 15-second animated social ads could show the refill loop in a way the unboxing video can't.\n\nRecent work: {{portfolioUrl}}\n\nOpen to a few ideas?\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? Reply \"unsubscribe\" or use {{unsubscribeUrl}}." },
      { type: "followup1", status: "approved", subject: "Re: Animated ads for the laundry refill launch",
        body: "Hi Marcus, a quick follow-up in case this got buried. Happy to sketch one ad concept for free so you can judge the fit.\n\n{{senderName}}\n{{postalAddress}}\nUnsubscribe: {{unsubscribeUrl}}" },
    ],
  },
  {
    name: "Northwind Robotics", domain: "northwindrobotics.example", industry: "Industrial hardware", location: "Pittsburgh, PA",
    size: "51-200", status: "replied", ageDays: 20,
    contact: { name: "Dana Okafor", role: "Marketing Director", email: "marketing@northwindrobotics.example", confidence: 90 },
    research: {
      summary: "Autonomous warehouse picking arms. Technical audience; site heavy on spec sheets.",
      hasVideo: true, videoNotes: "Raw factory-floor footage on YouTube; hard to see how the arm decides what to pick.",
      embeds: [{ provider: "youtube", url: "https://www.youtube.com/watch?v=example" }],
      social: { youtube: "https://youtube.com/@northwindrobotics.example" },
      triggers: [{ type: "hiring_marketers", detail: "Hiring a Content Marketing Manager." }],
      pains: ["Internal mechanism invisible in live footage", "Trade-show season coming"],
    },
    score: { b: [20, 12, 15, 10, 8], reasoning: "3D product animation fits perfectly; existing video is raw footage. Budget signals strong." },
    messages: [
      { type: "initial", status: "replied", sentDaysAgo: 9, subject: "Showing what the arm 'sees'", reply: "Hi, good timing. We're planning the booth for Automate in June. Could you send rough pricing for a 60-90 second piece? Dana",
        body: "Hi Dana,\n\nYour footage shows the arm working, but not how it decides. A 3D cutaway animation could show the vision system choosing a pick in slow motion, which would suit trade-show screens.\n\nRecent work: {{portfolioUrl}}\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? Reply \"unsubscribe\" or use {{unsubscribeUrl}}." },
    ],
  },
  {
    name: "Clearpath Clinics", domain: "clearpathclinics.example", industry: "Healthcare services", location: "Denver, CO",
    size: "51-200", status: "won", ageDays: 28,
    contact: { name: "Elena Ruiz", role: "Communications Lead", email: "comms@clearpathclinics.example", confidence: 88 },
    research: {
      summary: "Network of physiotherapy clinics. Patient-education content is text-only PDFs.",
      hasVideo: false, videoNotes: "None.",
      social: { facebook: "https://facebook.com/clearpathclinics.example" },
      triggers: [{ type: "expansion", detail: "Opening four new clinics this year." }],
      pains: ["Patient exercise instructions are hard to follow from PDFs"],
    },
    score: { b: [18, 25, 15, 10, 8], reasoning: "Clear educational-animation need, expanding, has budget." },
    messages: [
      { type: "initial", status: "replied", sentDaysAgo: 21, subject: "Animated exercise guides for patients", reply: "We'd like to try three exercises as a pilot. Can we set up a call next week?",
        body: "Hi Elena,\n\nYour home-exercise PDFs could become short animated loops patients can follow on their phone.\n\nRecent work: {{portfolioUrl}}\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? Reply \"unsubscribe\" or use {{unsubscribeUrl}}." },
    ],
  },
  {
    name: "Pebble & Pine Bakery", domain: "pebbleandpine.example", industry: "Local food & beverage", location: "Asheville, NC",
    size: "1-10", status: "disqualified", statusReason: "Score 34 < 60: single-location bakery, no budget signals.", ageDays: 8,
    research: {
      summary: "Single-location bakery with an online pre-order page.",
      hasVideo: false, videoNotes: "None.", social: { instagram: "https://instagram.com/pebbleandpine.example" },
      triggers: [], pains: [],
    },
    score: { b: [5, 20, 2, 0, 7], reasoning: "No video, but well outside the price range for animation projects." },
  },
  {
    name: "Orbitly", domain: "orbitly.example", industry: "B2B SaaS (devtools)", location: "Remote (US)",
    size: "11-50", status: "researched", ageDays: 2,
    research: {
      summary: "Observability tool for serverless apps. Docs-first site, launch video is a screen recording.",
      hasVideo: true, videoNotes: "Wistia-hosted screen recording, 4 minutes, no voiceover.",
      embeds: [{ provider: "wistia", url: "https://fast.wistia.net/embed/iframe/example" }],
      social: { youtube: "https://youtube.com/@orbitly.example", x: "https://x.com/orbitly_example" },
      triggers: [{ type: "product_launch", detail: "v2 launch announced for next month." }],
      pains: ["Abstract product (traces, spans) hard to picture"],
    },
  },
  { name: "Summit Legal Group", domain: "summitlegal.example", industry: "Professional services", location: "Chicago, IL", size: "11-50", status: "new", ageDays: 1 },
  { name: "Halo Fitness Studios", domain: "halofitness.example", industry: "Fitness", location: "Miami, FL", size: "11-50", status: "new", ageDays: 1 },
  { name: "Quanta Grid", domain: "quantagrid.example", industry: "Energy tech", location: "Boston, MA", size: "51-200", status: "new", ageDays: 0 },
  {
    name: "Brightside Tutoring", domain: "brightsidetutoring.example", industry: "Edtech", location: "Toronto, ON",
    size: "11-50", status: "lost", statusReason: "Replied: already working with an in-house animator.", ageDays: 25,
    contact: { name: "Sam Patel", role: "Growth Lead", email: "growth@brightsidetutoring.example", confidence: 80 },
    score: { b: [20, 15, 10, 10, 8], reasoning: "Good fit on paper." },
    messages: [
      { type: "initial", status: "replied", sentDaysAgo: 18, subject: "Animated course trailers", reply: "Thanks, but we already work with an in-house animator. Good luck!",
        body: "Hi Sam,\n\nShort animated trailers for each course page could lift sign-ups.\n\nRecent work: {{portfolioUrl}}\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? Reply \"unsubscribe\" or use {{unsubscribeUrl}}." },
    ],
  },
];

const MAXES = { industryFit: 25, videoGap: 25, budgetSignals: 20, triggers: 20, contactFound: 10 } as const;

async function main() {
  // Wipe in dependency order.
  await prisma.inboundMail.deleteMany();
  await prisma.senderState.deleteMany();
  await prisma.leadEvent.deleteMany();
  await prisma.message.deleteMany();
  await prisma.score.deleteMany();
  await prisma.research.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.agentRun.deleteMany();
  await prisma.suppression.deleteMany();
  await prisma.settings.deleteMany();

  await prisma.settings.create({
    data: {
      id: "default",
      // Portfolio, sender and postal address are still to be announced: placeholders until then.
      // Fill them in on the Settings page (or edit here and re-seed). Sending is refused while any remain.
      studioName: "Bathtub CEOs",
      portfolioUrl: "https://your-portfolio.example",
      senderName: process.env.SENDER_NAME ?? "Your Name",
      senderEmail: process.env.SENDER_EMAIL ?? "you@yourstudio.example",
      postalAddress: process.env.SENDER_POSTAL_ADDRESS ?? "123 Example St, City, ST 00000",
      icp: {
        industries: ["B2B SaaS", "DTC consumer goods", "Healthcare services", "Industrial hardware", "Edtech"],
        sizes: ["11-50", "51-200"],
        locations: ["United States", "Canada"],
        notes: "Companies with a product or process that is hard to show with live footage, and some marketing budget.",
      },
      offer: {
        services: ["Short-form drama series for social media stories (12 episodes of about 90 seconds per season)", "Website management", "Merch management"],
        priceMin: 3000, priceMax: 3000, currency: "USD",
        pitch: "A 12-episode drama series for your social media stories, about 90 seconds an episode, $3,000 per season with website and merch management included.",
      },
      tone: "Warm, plain-spoken, specific. No hype, no fake familiarity, no 'just checking in'.",
      dailySendCap: 30,
      minScore: 60,
      followupDays: [4, 9],
      sendSpacingSec: { min: 90, max: 420 },
      sendWindow: { enabled: true, days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" },
    },
  });

  const orchestrator = await prisma.agentRun.create({
    data: {
      agent: "orchestrator", status: "succeeded",
      input: { icp: "B2B SaaS and DTC brands", location: "United States", limit: 10 },
      output: { found: leads.length, qualified: 4, drafts: 5 },
      inputTokens: 182_400, outputTokens: 21_300, costUsd: 0.87,
      startedAt: daysAgo(3), finishedAt: new Date(daysAgo(3).getTime() + 11 * 60_000),
    },
  });

  for (const l of leads) {
    const createdAt = daysAgo(l.ageDays);
    const company = await prisma.company.create({
      data: {
        name: l.name, domain: l.domain, website: `https://${l.domain}`, industry: l.industry,
        location: l.location, size: l.size, source: "seed", status: l.status,
        statusReason: l.statusReason, createdAt,
      },
    });
    const events: { kind: string; detail?: string; at: Date }[] = [{ kind: "created", detail: "Added from seed data", at: createdAt }];

    const contact = l.contact
      ? await prisma.contact.create({
          data: {
            companyId: company.id, name: l.contact.name, role: l.contact.role, email: l.contact.email,
            emailConfidence: l.contact.confidence, isRoleAddress: true,
          },
        })
      : null;

    if (l.research) {
      await prisma.research.create({
        data: {
          companyId: company.id, websiteSummary: l.research.summary, hasVideoOnSite: l.research.hasVideo,
          videoQualityNotes: l.research.videoNotes, videoEmbeds: l.research.embeds ?? [],
          socialPresence: l.research.social, recentTriggers: l.research.triggers, painPoints: l.research.pains,
          sourcesFetched: [`https://${l.domain}`],
        },
      });
      events.push({ kind: "researched", detail: "Website read and summarized", at: new Date(createdAt.getTime() + 3_600_000) });
    }

    if (l.score) {
      const [industryFit, videoGap, budgetSignals, triggers, contactFound] = l.score.b;
      const breakdown: ScoreBreakdown = {
        industryFit: { points: industryFit, max: MAXES.industryFit },
        videoGap: { points: videoGap, max: MAXES.videoGap },
        budgetSignals: { points: budgetSignals, max: MAXES.budgetSignals },
        triggers: { points: triggers, max: MAXES.triggers },
        contactFound: { points: contactFound, max: MAXES.contactFound },
      };
      const total = l.score.b.reduce((a, b) => a + b, 0);
      await prisma.score.create({ data: { companyId: company.id, total, breakdown, reasoning: l.score.reasoning } });
      events.push({ kind: "scored", detail: `Scored ${total}/100`, at: new Date(createdAt.getTime() + 2 * 3_600_000) });
    }

    for (const m of l.messages ?? []) {
      const sentAt = m.sentDaysAgo !== undefined ? daysAgo(m.sentDaysAgo) : null;
      const msg = await prisma.message.create({
        data: {
          companyId: company.id, contactId: contact?.id, type: m.type, subject: m.subject, body: m.body,
          status: m.status, sentAt, approvedAt: m.status === "draft" ? null : sentAt ?? new Date(),
        },
      });
      if (m.reply && sentAt) {
        await prisma.inboundMail.create({
          data: {
            messageId: `<seed.${msg.id}@${l.domain}>`, kind: "reply", fromAddress: contact?.email, companyId: company.id,
            outboundId: msg.id, snippet: m.reply, receivedAt: new Date(sentAt.getTime() + DAY),
          },
        });
      }
      events.push({ kind: "draft_created", detail: `${m.type} drafted`, at: new Date(createdAt.getTime() + 3 * 3_600_000) });
      if (sentAt) events.push({ kind: "sent", detail: `${m.type} sent`, at: sentAt });
      if (m.status === "replied" && sentAt) events.push({ kind: "replied", detail: "Reply received", at: new Date(sentAt.getTime() + DAY) });
    }
    if (l.statusReason) events.push({ kind: "status_changed", detail: `→ ${l.status}: ${l.statusReason}`, at: new Date() });

    await prisma.leadEvent.createMany({
      data: events.map((e) => ({ companyId: company.id, kind: e.kind, detail: e.detail, createdAt: e.at })),
    });

    for (const agent of ["scout", ...(l.research ? ["researcher"] : []), ...(l.score ? ["scorer"] : []), ...(l.messages ? ["copywriter"] : [])]) {
      await prisma.agentRun.create({
        data: {
          agent, parentId: orchestrator.id, companyId: company.id, status: "succeeded",
          input: { companyId: company.id }, output: { ok: true },
          inputTokens: 6000, outputTokens: 900, costUsd: 0.03, startedAt: createdAt, finishedAt: createdAt,
        },
      });
    }
  }

  await prisma.agentRun.create({
    data: {
      agent: "researcher", parentId: orchestrator.id, status: "failed",
      input: { url: "https://timeout-site.example" }, error: "fetch_website: request timed out after 15s",
      startedAt: daysAgo(3), finishedAt: daysAgo(3),
    },
  });

  await prisma.suppression.createMany({
    data: [
      { kind: "email", value: "optout@unsubscribed.example", reason: "unsubscribe" },
      { kind: "domain", value: "competitor-studio.example", reason: "manual" },
    ],
  });

  const counts = {
    companies: await prisma.company.count(),
    contacts: await prisma.contact.count(),
    messages: await prisma.message.count(),
    agentRuns: await prisma.agentRun.count(),
  };
  console.log("Seeded:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
