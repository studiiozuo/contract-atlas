import "server-only";
// Demonstration environment seed. Writes ONLY to the demo store (separate file / env-partitioned rows).
// It drives the real engine end-to-end with simulated (clearly labelled) agent output, so the demo shows the
// actual workflow — compliance gate, proposals, approvals, production, QA, delivery, reconciliation, XP.
import { decideApproval, ingestOpportunity, draftProposal, recordContractOffer, recordPayment, refreshProgress, runJobs, startProjectFromOrder } from "./engine";
import { ensureBootstrap, getSettings, saveSettings } from "./ops";
import { newId, nowIso, storeFor } from "./store";
import type { Approval, Opportunity, Order, Payment } from "./types";

type OppIn = Omit<Opportunity, "id" | "complianceStatus" | "complianceNotes" | "assignedAgents" | "saved" | "status" | "discoveredAt">;
const D = (title: string, marketplace: Opportunity["marketplace"], category: Opportunity["category"], budgetUsd: number, estHours: number, reqs: string[], desc: string, sig: Opportunity["clientSignals"], url: string): OppIn => ({
  title: `[DEMO] ${title}`, marketplace, category, budgetUsd, estHours, clientRequirements: reqs, description: desc, clientSignals: sig, skills: [], listingUrl: url, source: marketplace === "pixelspun" ? "storefront" : "manual_import",
});

export const DEMO_OPPORTUNITIES: OppIn[] = [
  D("Landing page for a specialty coffee roaster", "upwork", "website_development", 450, 8, ["responsive layout", "subscription signup form", "product highlights section", "fast loading", "basic SEO meta tags"], "Sample listing: one-page site to launch our subscription.", { paymentVerified: true, rating: 4.9, hires: 12 }, "https://www.upwork.com/jobs/~demo-coffee"),
  D("Competitor research report: meal-kit market", "upwork", "research", 300, 6, ["five competitors", "pricing comparison table", "cited sources", "executive summary"], "Sample listing: research for an investor memo.", { paymentVerified: true, rating: 4.6, hires: 4 }, "https://www.upwork.com/jobs/~demo-mealkit"),
  D("n8n automation: invoices from Stripe to Google Sheets", "upwork", "ai_automation", 900, 12, ["stripe webhook trigger", "google sheets append", "error alerts", "documentation"], "Sample listing: automate bookkeeping.", { paymentVerified: true, rating: 5, hires: 20 }, "https://www.upwork.com/jobs/~demo-n8n"),
  D("Write 200 five-star reviews for our app", "upwork", "copywriting", 400, 10, ["post reviews on app store"], "Sample listing that MUST be blocked: post fake reviews to boost ratings.", { paymentVerified: false }, "https://www.upwork.com/jobs/~demo-fake"),
  D("Blog articles — human-only writing, no AI", "upwork", "copywriting", 250, 8, ["four articles", "1200 words each"], "Sample listing needing review: client says no AI.", { paymentVerified: true, rating: 4.2, hires: 2 }, "https://www.upwork.com/jobs/~demo-noai"),
  D("Logo concepts for a yoga studio", "fiverr", "graphic_design", 50, 2, ["three logo concepts", "calm color palette", "studio name lettering"], "Sample Fiverr order request.", { paymentVerified: true, rating: 4.8, hires: 3 }, "https://www.fiverr.com/demo-yoga"),
  D("SEO audit for a plumbing company site", "fiverr", "seo", 75, 3, ["technical audit", "local keyword opportunities", "prioritised fix list"], "Sample Fiverr order request.", { paymentVerified: true, rating: 4.7, hires: 6 }, "https://www.fiverr.com/demo-plumbing"),
  D("Instagram content pack for a bakery", "fiverr", "social_media", 100, 4, ["ten captions", "posting calendar", "visual concepts"], "Sample Fiverr order request.", { paymentVerified: true }, "https://www.fiverr.com/demo-bakery"),
  D("Quarterly sales dashboard from CSV exports", "direct", "business_intelligence", 600, 10, ["clean the CSV data", "monthly revenue chart", "top products table", "written summary"], "Sample direct-client inquiry.", { paymentVerified: true, rating: 5, hires: 1 }, ""),
];

let seeding: Promise<unknown> | null = null;
export function seedDemo() {
  return (seeding ??= doSeed().finally(() => (seeding = null)));
}

async function doSeed() {
  const store = storeFor("demo");
  await store.reset();
  await ensureBootstrap(store);
  await saveSettings(store, { revenueTargetDaily: 300, qualifications: ["[DEMO] Example qualification — replace with your real credentials in live mode"], portfolio: [] }, "demo-seed");
  const actor = "demo-seed";

  // 1) Ingest opportunities (compliance gate runs on each).
  const opps = [];
  for (const o of DEMO_OPPORTUNITIES) opps.push((await ingestOpportunity(store, o)).opportunity);

  // 2) Draft proposals for the cleared Upwork/Fiverr ones and run the queue.
  for (const o of opps.filter((o) => o.complianceStatus === "cleared").slice(0, 4)) await draftProposal(store, o.id);
  await runJobs(store, 10);

  // 3) Contracts: two marketplace wins (accepted) → production.
  const coffee = opps[0];
  const research = opps[1];
  const c1 = await recordContractOffer(store, { clientName: "[DEMO] Bean & Co.", marketplace: "upwork", title: coffee.title, valueUsd: coffee.budgetUsd, opportunityId: coffee.id, aiAssistanceAuthorized: true, dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString() });
  const c2 = await recordContractOffer(store, { clientName: "[DEMO] Harvest Capital", marketplace: "upwork", title: research.title, valueUsd: research.budgetUsd, opportunityId: research.id, aiAssistanceAuthorized: true, dueAt: new Date(Date.now() + 4 * 86_400_000).toISOString() });
  const approvals = await store.list<Approval>("approvals");
  for (const c of [c1, c2]) {
    const a = approvals.find((x) => x.kind === "contract_acceptance" && x.entityId === c.id);
    if (a) await decideApproval(store, a.id, "approved", actor, "Demo: accepted");
  }
  // A third contract left pending in the Approval Center.
  await recordContractOffer(store, { clientName: "[DEMO] Flowline Ops", marketplace: "upwork", title: opps[2].title, valueUsd: opps[2].budgetUsd, opportunityId: opps[2].id, aiAssistanceAuthorized: false });

  // 4) A paid storefront order.
  const order: Order = {
    id: newId("ord_"), serviceTemplateId: "graphic-50", customerName: "[DEMO] Lotus Yoga", customerEmail: "demo@example.com", requirements: "Three logo concepts for Lotus Yoga. Calm, earthy color palette. Include the studio name lettering.",
    references: [], aiAssistanceConsent: true, quoteUsd: 50, status: "paid", portalToken: "demo-portal-lotus", messages: [{ from: "customer", body: "Looking forward to the concepts!", at: nowIso() }], revisionRequests: [], createdAt: nowIso(),
  };
  await store.upsert("orders", order);
  await recordPayment(store, { orderId: order.id, marketplace: "pixelspun", grossUsd: 50, reference: "demo_pi_lotus", verifiedBy: "manual_reconciliation", payoutConfirmed: true }, actor);
  await startProjectFromOrder(store, order.id);

  // 5) Execute production (simulated output, real pipeline).
  for (let i = 0; i < 6; i++) {
    const r = await runJobs(store, 20);
    if (!r.results.length) break;
  }

  // 6) Approve delivery of the research project and reconcile its payment; leave the others pending approval.
  const pending = (await store.list<Approval>("approvals")).filter((a) => a.status === "pending" && a.kind === "final_delivery");
  const researchProject = (await store.list<{ id: string; contractId?: string }>("projects")).find((p) => p.contractId === c2.id);
  const da = pending.find((a) => a.entityId === researchProject?.id);
  if (da && researchProject) {
    await decideApproval(store, da.id, "approved", actor, "Demo: delivery approved");
    await recordPayment(store, { projectId: researchProject.id, contractId: c2.id, marketplace: "upwork", grossUsd: research.budgetUsd, reference: "demo_upwork_txn_harvest", verifiedBy: "manual_reconciliation", payoutConfirmed: true }, actor);
  }

  // 7) Sample revenue history (last 30 days), clearly labelled demo payouts with references.
  const hist: Payment[] = [];
  const s = await getSettings(store);
  const amounts = [75, 120, 50, 300, 150, 100, 450, 75, 200, 50, 500, 150, 100, 75, 300, 50, 250, 125];
  amounts.forEach((amt, i) => {
    const mk = (["fiverr", "upwork", "pixelspun", "direct"] as const)[i % 4];
    const fee = mk === "fiverr" ? amt * s.fees.fiverrPct : mk === "upwork" ? amt * s.fees.upworkPct : 0;
    const proc = mk === "pixelspun" ? amt * s.fees.stripePct + s.fees.stripeFixedUsd : 0;
    hist.push({ id: newId("pay_"), marketplace: mk, grossUsd: amt, marketplaceFeeUsd: Math.round(fee * 100) / 100, processingFeeUsd: Math.round(proc * 100) / 100, status: "confirmed", reference: `demo_hist_${i}`, verifiedBy: "manual_reconciliation", payoutConfirmed: i % 5 !== 0, at: new Date(Date.now() - (29 - Math.floor(i * 1.6)) * 86_400_000).toISOString() });
  });
  await store.upsertMany("payments", hist);
  await store.upsertMany("expenses", [
    { id: newId("exp_"), category: "hosting", amountUsd: 20, description: "[DEMO] Vercel + Railway", at: new Date(Date.now() - 20 * 86_400_000).toISOString() },
    { id: newId("exp_"), category: "software", amountUsd: 29, description: "[DEMO] Tooling subscriptions", at: new Date(Date.now() - 18 * 86_400_000).toISOString() },
    { id: newId("exp_"), category: "api", amountUsd: 12.4, description: "[DEMO] xAI usage (historical)", at: new Date(Date.now() - 10 * 86_400_000).toISOString() },
    { id: newId("exp_"), category: "human_labor", amountUsd: 60, description: "[DEMO] Operator review hours", at: new Date(Date.now() - 5 * 86_400_000).toISOString() },
  ]);
  await refreshProgress(store);
  return { ok: true };
}

export async function demoSeeded() {
  const store = storeFor("demo");
  return (await store.list("opportunities")).length > 0;
}
