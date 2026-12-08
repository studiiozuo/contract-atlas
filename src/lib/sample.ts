import "server-only";
// Demonstration records so the interface can be explored before any API key is configured.
// Every record has isSample=true, a "SAMPLE-" solicitation number, source "sample" and no external URL.
// They are excluded from verified KPIs and capped at Low confidence. Remove them from Settings.
import type { ActiveContract, Opportunity, Supplier } from "./types";
import { defaultFinancialInputs } from "./engine/financial";

const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

function sample(p: Partial<Opportunity> & Pick<Opportunity, "id" | "title" | "buyer" | "buyerType" | "category">): Opportunity {
  const now = new Date().toISOString();
  return {
    noticeType: "solicitation",
    verificationClass: "verified_open",
    status: "open",
    description: "",
    source: "sample",
    discoveredAt: now,
    discoveredBy: "sample-data",
    lastVerifiedAt: now,
    financial: defaultFinancialInputs(),
    signals: { competition: "unknown" },
    requirements: [],
    documents: [],
    tasks: [],
    audit: [{ at: now, actor: "founder", action: "sample data loaded" }],
    isSample: true,
    pipelineStage: "Discovered",
    pipelineEnteredAt: now,
    ...p,
  };
}

export function sampleOpportunities(): Opportunity[] {
  return allSamples().filter((o) => o.buyerType === "defense" || o.buyerType === "federal");
}

function allSamples(): Opportunity[] {
  return [
    sample({
      id: "sample-001",
      title: "[SAMPLE] Embroidered polo shirts for installation staff",
      solicitationNumber: "SAMPLE-0001",
      buyer: "Department of the Army (sample)",
      buyerType: "defense",
      militaryBranch: "Army",
      category: "Uniforms and apparel",
      naics: "315250",
      psc: "8415",
      setAside: "SBA",
      deadline: days(24),
      postedDate: days(-3),
      placeOfPerformance: "San Antonio, TX",
      state: "TX",
      description: "Supply 2,400 embroidered polo shirts in assorted sizes with unit logo. Berry Amendment compliant fabric required. Delivery within 60 days of award.",
      publishedValue: { amount: 72000, basis: "estimate" },
      financial: defaultFinancialInputs({ units: 2400, unitPrice: 29, unitCost: 17.5, laborCost: 3600, transportCost: 1800, insuranceCost: 600, adminCost: 1200, awardProbability: 0.25, awardProbabilityBasis: "Small-business set-aside; 3–6 expected offers (sample assumption)", durationMonths: 2, supplierLeadTimeDays: 30 }),
      signals: { competition: "medium", hasVerifiedSupplier: false, inHouseCapability: false, prepDaysRequired: 10 },
      requirements: [
        { id: "r1", text: "Active SAM.gov registration at time of offer", mandatory: true, category: "registration", compliance: "pending_verification", citation: { section: "L.2 (sample)", quote: "Offerors must be registered in SAM" } },
        { id: "r2", text: "Small business set-aside under NAICS 315250", mandatory: true, category: "set_aside", compliance: "pending_verification", citation: { section: "Cover page (sample)" } },
        { id: "r3", text: "Berry Amendment compliant textiles (domestic sourcing)", mandatory: true, category: "domestic_sourcing", compliance: "pending_verification", citation: { section: "C.3 (sample)" } },
      ],
    }),
    sample({
      id: "sample-002",
      title: "[SAMPLE] Website redesign and accessibility remediation",
      solicitationNumber: "SAMPLE-0002",
      buyer: "County of Maricopa (sample)",
      buyerType: "municipal",
      category: "Website development",
      naics: "541511",
      state: "AZ",
      deadline: days(18),
      description: "Redesign public website (~120 pages), WCAG 2.1 AA remediation, CMS training. Fixed price.",
      publishedValue: { amount: 85000, basis: "estimate" },
      financial: defaultFinancialInputs({ revenueOverride: 78000, laborCost: 41000, adminCost: 2500, insuranceCost: 900, awardProbability: 0.2, awardProbabilityBasis: "Open competition, local preference (sample assumption)", durationMonths: 4, buyerPaymentTermsDays: 45, supplierLeadTimeDays: 0, supplierDepositPct: 0 }),
      signals: { competition: "high", inHouseCapability: true, prepDaysRequired: 12 },
    }),
    sample({
      id: "sample-003",
      title: "[SAMPLE] Printing of public outreach brochures (250,000)",
      solicitationNumber: "SAMPLE-0003",
      buyer: "Department of Transportation (sample)",
      buyerType: "federal",
      category: "Printing",
      naics: "323111",
      deadline: days(9),
      description: "Print and deliver 250,000 tri-fold brochures to 4 regional offices.",
      publishedValue: { amount: 60000, basis: "estimate" },
      financial: defaultFinancialInputs({ units: 250000, unitPrice: 0.21, unitCost: 0.13, transportCost: 2200, adminCost: 800, awardProbability: 0.3, awardProbabilityBasis: "Simple commodity buy; price-driven (sample assumption)", durationMonths: 1, supplierLeadTimeDays: 14, supplierQuoteVerified: true }),
      signals: { competition: "medium", hasVerifiedSupplier: true, prepDaysRequired: 4 },
    }),
    sample({
      id: "sample-004",
      title: "[SAMPLE] Base-wide janitorial services (5 years)",
      solicitationNumber: "SAMPLE-0004",
      buyer: "Department of the Air Force (sample)",
      buyerType: "defense",
      militaryBranch: "Air Force",
      category: "Facilities maintenance",
      naics: "561720",
      setAside: "8A",
      deadline: days(30),
      description: "Janitorial services for 40 buildings. Requires performance bond of $500,000.",
      publishedValue: { amount: 9_500_000, basis: "ceiling" },
      financial: defaultFinancialInputs({ revenueOverride: 1_800_000, laborCost: 1_350_000, bondingCost: 15000, insuranceCost: 22000, adminCost: 60000, durationMonths: 12, buyerPaymentTermsDays: 30, supplierLeadTimeDays: 0, supplierDepositPct: 0, awardProbability: 0.08 }),
      signals: { competition: "high", incumbentKnown: true },
      requirements: [{ id: "r1", text: "Performance bond of $500,000", mandatory: true, category: "bonding", compliance: "pending_verification" }],
    }),
    sample({
      id: "sample-005",
      title: "[SAMPLE] Supplier diversity program registration",
      buyer: "Large retailer (sample)",
      buyerType: "corporate",
      category: "Commercial supplies",
      noticeType: "supplier_program",
      verificationClass: "supplier_registration",
      status: "unknown",
      description: "Supplier onboarding program. This is NOT an open contract.",
    }),
    sample({
      id: "sample-006",
      title: "[SAMPLE] Predicted recompete: IT help desk support",
      buyer: "Department of Veterans Affairs (sample)",
      buyerType: "federal",
      category: "Commercial IT services",
      naics: "541519",
      noticeType: "forecast",
      verificationClass: "predicted",
      status: "unknown",
      description: "PREDICTION: historical award period of performance ends in ~10 months. A follow-on may or may not be competed.",
      publishedValue: { amount: 1_200_000, basis: "published_award" },
      signals: { competition: "unknown", incumbentKnown: true },
    }),
    sample({
      id: "sample-007",
      title: "[SAMPLE] Promotional products for recruiting events",
      solicitationNumber: "SAMPLE-0007",
      buyer: "Texas Department of Public Safety (sample)",
      buyerType: "state",
      category: "Promotional products",
      naics: "339999",
      state: "TX",
      deadline: days(15),
      description: "Branded tote bags, pens and water bottles; 12,000 units total.",
      publishedValue: { amount: 38000, basis: "estimate" },
      financial: defaultFinancialInputs({ units: 12000, unitPrice: 3.1, unitCost: 1.85, transportCost: 900, adminCost: 600, awardProbability: 0.3, awardProbabilityBasis: "HUB subcontracting plan required (sample assumption)", durationMonths: 1, supplierLeadTimeDays: 25 }),
      signals: { competition: "low", prepDaysRequired: 6 },
      pipelineStage: "Supplier sourcing",
    }),
    sample({
      id: "sample-008",
      title: "[SAMPLE] Training video production (closed)",
      solicitationNumber: "SAMPLE-0008",
      buyer: "Department of Energy (sample)",
      buyerType: "federal",
      category: "Multimedia production",
      naics: "512110",
      status: "closed",
      deadline: days(-5),
      description: "Closed sample notice to illustrate status gates.",
      publishedValue: { amount: 120000, basis: "estimate" },
    }),
  ];
}

export function sampleSuppliers(): Supplier[] {
  return [
    { id: "sample-sup-1", name: "Example Apparel Mill (sample)", products: ["polo shirts", "embroidery", "uniforms", "apparel"], naicsCodes: ["315250"], location: "North Carolina", state: "NC", leadTimeDays: 30, minimumOrder: "500 units", certifications: ["Berry Amendment (claimed)"], verification: "unverified", source: "sample", quotes: [], communications: [], isSample: true },
    { id: "sample-sup-2", name: "Example Commercial Printers (sample)", products: ["brochures", "printing", "offset", "mailing"], naicsCodes: ["323111"], location: "Ohio", state: "OH", leadTimeDays: 14, certifications: [], verification: "verified", source: "sample", quotes: [{ id: "q1", opportunityId: "sample-003", item: "Tri-fold brochure", unitPrice: 0.13, quantity: 250000, leadTimeDays: 14, receivedAt: new Date().toISOString(), verified: true }], communications: [], isSample: true },
  ];
}

export function sampleContracts(): ActiveContract[] {
  return [
    {
      id: "sample-ctr-1",
      title: "[SAMPLE] Office supply BPA call",
      buyer: "General Services Administration (sample)",
      awardedValue: 24000,
      startDate: days(-40),
      milestones: [
        { id: "m1", title: "First delivery", due: days(-20), done: true },
        { id: "m2", title: "Second delivery", due: days(10), done: false },
      ],
      invoices: [{ id: "i1", number: "INV-S-001", amount: 12000, issuedAt: days(-19), dueAt: days(11), paidAt: undefined }],
      costsIncurred: 8100,
      isSample: true,
    },
  ];
}
