/**
 * Live acquisition mission: FCC Beaumont FY27 Q2 Bread (solicitation 15B50227Q00000017).
 *
 * Everything here was read from a primary source on 2026-12-12 and carries that source:
 *  - SAM.gov Opportunities API record (notice 40e11cf604e74eaaaf8a9cf9fcdb3d31)
 *  - the 31-page solicitation PDF attached to that notice (BRQ_15B50227Q00000017.pdf), cited by page
 *  - USAspending.gov award records (award IDs below)
 *  - the GrokBot research report, kept separately as unverified research until checked
 * Nothing in this file is a supplier quote, a certification or a commitment.
 */

export type Verify = "verified" | "conflict" | "unverified" | "not_found";
export type ComplianceClass = "verified_compliant" | "pending_verification" | "clarification_required" | "noncompliant" | "not_applicable";

export interface LineItem {
  clin: string; name: string; spec: string; qty: number; unit: "PG" | "EA"; unitLabel: string;
  perPack?: number; equivalent?: string; priceBasis: string; page: number;
}

export interface ComplianceRow {
  id: string; requirement: string; source: string; page: string; clause?: string;
  evidence: string; owner: "Owner" | "Supplier" | "Contract Atlas" | "Contracting officer";
  status: ComplianceClass; issue?: string; material: boolean;
}

export interface AwardRow { piid: string; recipient: string; amount: number; start: string; end: string; description: string; note?: string }

export interface ResearchClaim { claim: string; source: string; status: Verify; check: string }

export const SOL_PDF = "BRQ_15B50227Q00000017.pdf";
const SAM = "SAM.gov Opportunities API, notice 40e11cf604e74eaaaf8a9cf9fcdb3d31";

export const BEAUMONT = {
  id: "fcc-beaumont-bread-fy27q2",
  name: "FCC Beaumont — Commercial Bread Supply",
  solicitation: "15B50227Q00000017",
  requisition: "15B50227PR000096",
  noticeId: "40e11cf604e74eaaaf8a9cf9fcdb3d31",
  samTitle: "FY27 Q2 Bread",
  noticeType: "Combined Synopsis/Solicitation (RFQ)",
  agency: "Department of Justice · Federal Bureau of Prisons · FCC Beaumont",
  officeCode: "15B502",
  posted: "2026-12-10",
  deadline: "2026-12-15T10:00:00-06:00",
  deadlineText: "Tuesday, December 15, 2026, 10:00 AM Central",
  deliveryPeriod: { from: "2027-01-04", to: "2027-03-31", firstDelivery: "2027-01-08" },
  deliverTo: "Federal Bureau of Prisons, FCC Beaumont, 5980 Knauth Road, Beaumont, TX 77705",
  deliverToLatLng: null as null | { lat: number; lng: number },
  naics: "311812", psc: "8920",
  method: "Request for quote (RFQ), firm fixed price, government purchase order",
  evaluation: "Lowest price technically acceptable and past performance (52.212-2, page 31)",
  singleAward: true,
  samUrl: "https://sam.gov/opp/40e11cf604e74eaaaf8a9cf9fcdb3d31/view",
  contacts: [
    { name: "Dillon Tydlacka", role: "Contract Specialist / Contracting Officer (signs block 31)", email: "dtydlacka@bop.gov", source: `${SAM}; solicitation p.1` },
    { name: "Celeste Valderas", role: "Secondary point of contact", email: "cvalderas@bop.gov", source: `${SAM}; solicitation p.7` },
  ],
  submission: {
    email: ["dtydlacka@bop.gov", "cvalderas@bop.gov"],
    usps: "Federal Bureau of Prisons, Federal Correctional Complex, P.O. Box 26015, Beaumont, Texas 77720-6015, Attn: Dillon Tydlacka, Contract Specialist",
    carrier: "Federal Bureau of Prisons, Federal Correctional Complex, 5980 Knauth Road, Beaumont, Texas 77705, Attn: Dillon Tydlacka, Contract Specialist",
    notAccepted: "Faxed quotations and photocopies",
    page: "6–7",
  },
  documents: [
    { name: "Solicitation (SF 1449 + continuation, 31 pages)", file: SOL_PDF, url: "https://sam.gov/api/prod/opps/v3/opportunities/resources/files/0326fa46fabe4b2693edd5ccf585348c/download", retrieved: "2026-12-12", note: "Only attachment on the notice. Section J lists no other attachments (p.27)." },
    { name: "SAM.gov notice description", file: null, url: "https://sam.gov/opp/40e11cf604e74eaaaf8a9cf9fcdb3d31/view", retrieved: "2026-12-12", note: "“Please review the attached documents for further details.”" },
  ],
  amendments: { count: 0, checked: "2026-12-12T04:14Z", note: "No amendments on SAM.gov when checked. Check again before submitting." },
  lineItems: [
    { clin: "0001", name: "Whole wheat hamburger rolls", qty: 11000, unit: "PG", unitLabel: "package of 12", perPack: 12, equivalent: "132,000 rolls", priceBasis: "Price per package (PG)", page: 4,
      spec: "Bread, Roll, Enriched, Sandwich (Hamburger), Whole Wheat, Pan Baked, Sliced, Fresh, Seedless. CID A-A-20053C, Type I (enrichment per 21 CFR §136.115), Class C sandwich (hamburger), Style 2 whole wheat, Bake Type a pan baked, Slice Type 1 sliced, Product State a fresh (21 CFR §101.95), Seed type (1) seedless, conventional. Delivered within 48 hours after baking. 12 per pack." },
    { clin: "0002", name: "Whole wheat hot dog rolls", qty: 6676, unit: "PG", unitLabel: "package of 12", perPack: 12, equivalent: "80,112 rolls", priceBasis: "Price per package (PG)", page: 4,
      spec: "Bread, Roll, Enriched, Finger (Hot Dog), Whole wheat, Pan Baked, Sliced, Fresh, Seedless. CID A-A-20053C, Type I, Class D finger (hot dog), Style 4 other (whole wheat), Bake Type a pan baked, Slice Type 1 sliced, Product State a fresh, Seed type (1) seedless, conventional. Delivered within 48 hours after baking. 12 per pack." },
    { clin: "0003", name: "Certified Kosher Parve whole wheat bread", qty: 1476992, unit: "EA", unitLabel: "1 oz slice", equivalent: "67,136 loaves at 22 slices", priceBasis: "Price per slice (EA). State loaf size and slices per loaf on the quote.", page: 4,
      spec: "Kosher Bread, Whole Wheat, 1 ounce slices. Each loaf 1 to 1.5 pounds. Certified Kosher Parve. First ingredient on the label must be whole wheat flour. Quantity based on 22 slices per loaf." },
  ] satisfies LineItem[],
  delivery: "Weekly deliveries; weekly quantities discussed upon award (p.4). Rolls delivered within 48 hours after baking. FOB destination (block 11).",

  /** Questions for the contracting officer, in writing (p.6 says all communication must be written to the CO). */
  clarifications: [
    { id: "q-setaside", priority: "critical", text: "Block 10 of the SF 1449 marks Small Business, and Section I incorporates 52.219-6 (Notice of Total Small Business Set-Aside) and 52.219-33 (Nonmanufacturer Rule), while the SAM.gov notice lists “No Set aside used.” Is this requirement a total small business set-aside, and does the nonmanufacturer rule apply?" },
    { id: "q-partial", priority: "high", text: "The solicitation states the Government intends a single award. Will quotes for fewer than all three line items be considered, or must a quote cover CLINs 0001–0003?" },
    { id: "q-weekly", priority: "medium", text: "Can you share the expected weekly quantities, delivery day and receiving hours so suppliers can plan production for the 48-hour freshness requirement?" },
    { id: "q-sample", priority: "medium", text: "If samples are requested before award (p.7), how many of each item, and by when?" },
    { id: "q-terms", priority: "low", text: "What payment terms apply to the purchase order (p.7 says “applicable net terms”), and should invoices go to the block 18a address?" },
  ],
} as const;

export const COMPLIANCE: ComplianceRow[] = [
  { id: "c-sam", requirement: "Active SAM.gov registration; UEI on the quote", source: SOL_PDF, page: "1, 6", clause: "52.212-4 (DEV), 52.204-13 (DEV)", evidence: "SAM.gov entity record showing Active status and UEI", owner: "Owner", status: "pending_verification", issue: "Confirm the bidding company is active in SAM.gov today. New registrations usually take longer than the 2 business days left.", material: true },
  { id: "c-setaside", requirement: "Set-aside status and eligibility", source: `${SOL_PDF}; ${SAM}`, page: "1, 3, 20", clause: "52.219-6 (DEV) Total Small Business Set-Aside", evidence: "CO's written answer; bidder's size representation in SAM (NAICS 311812)", owner: "Contracting officer", status: "clarification_required", issue: "Conflict: the PDF marks Small Business and incorporates 52.219-6, but the SAM.gov listing says no set-aside. If it is set aside, only small businesses may quote.", material: true },
  { id: "c-nmr", requirement: "Nonmanufacturer rule (if set aside): a reseller must supply products made by a small business manufacturer in the U.S.", source: SOL_PDF, page: "3, 20", clause: "52.219-33 (DEV) Nonmanufacturer Rule", evidence: "Manufacturer's size status for NAICS 311812 and plant location, in writing", owner: "Supplier", status: "clarification_required", issue: "If the rule applies, a reseller cannot quote bread baked by a large bakery (for example Bimbo or Flowers plants). Resolve together with the set-aside question.", material: true },
  { id: "c-single", requirement: "Single award covering all line items", source: SOL_PDF, page: "7", evidence: "Quote covers CLINs 0001, 0002 and 0003, or CO confirms partial quotes are acceptable", owner: "Owner", status: "clarification_required", issue: "Need a source for both the rolls and the certified kosher parve bread, or confirmation that partial quotes count.", material: true },
  { id: "c-spec-rolls", requirement: "Rolls meet CID A-A-20053C Type I, whole wheat, pan baked, sliced, seedless, 12 per pack", source: SOL_PDF, page: "4", clause: "CID A-A-20053C", evidence: "Supplier product spec sheet and label; enrichment per 21 CFR 136.115", owner: "Supplier", status: "pending_verification", material: true },
  { id: "c-fresh", requirement: "Rolls delivered within 48 hours after baking; weekly deliveries", source: SOL_PDF, page: "4", evidence: "Supplier's written bake and delivery schedule to Beaumont", owner: "Supplier", status: "pending_verification", material: true },
  { id: "c-kosher", requirement: "Certified Kosher Parve whole wheat bread; whole wheat flour first ingredient; loaf 1–1.5 lb; 1 oz slices", source: SOL_PDF, page: "4", evidence: "Current kosher certificate naming the product (agency, product, expiry) and the product label", owner: "Supplier", status: "pending_verification", material: true },
  { id: "c-loaf", requirement: "Quote states loaf size and slices per loaf; price per slice", source: SOL_PDF, page: "4", evidence: "Filled quote line for CLIN 0003", owner: "Contract Atlas", status: "pending_verification", material: true },
  { id: "c-blocks", requirement: "Complete SF 1449 blocks 12, 17, 23, 24 and 30; sign and return", source: SOL_PDF, page: "1", clause: "Block 28 marked: contractor must sign", evidence: "Signed SF 1449", owner: "Owner", status: "pending_verification", material: true },
  { id: "c-pricing-place", requirement: "All pricing, item descriptions and case counts only on the line items", source: SOL_PDF, page: "6", evidence: "Quote sheet review", owner: "Contract Atlas", status: "pending_verification", material: true },
  { id: "c-212-1", requirement: "Offer includes solicitation number, offeror name, address, phone, UEI and EFT indicator", source: SOL_PDF, page: "29", clause: "52.212-1 (DEV)(a)", evidence: "Quote cover page", owner: "Owner", status: "pending_verification", material: true },
  { id: "c-reps", requirement: "Representations and certifications (52.212-3), plus 52.203-18 and 52.222-56", source: SOL_PDF, page: "1, 28", clause: "52.212-3, 52.203-18, 52.222-56 (DEV)", evidence: "Current reps and certs in SAM.gov; signed statements where required", owner: "Owner", status: "pending_verification", material: true },
  { id: "c-submit", requirement: "Submit by 10:00 AM Central, Dec 15, 2026, by email to both contacts (or USPS/carrier); no fax or photocopies", source: SOL_PDF, page: "1, 6–7", evidence: "Sent email with timestamp; delivery receipt", owner: "Owner", status: "pending_verification", material: true },
  { id: "c-samples", requirement: "Product samples may be requested before award", source: SOL_PDF, page: "7", evidence: "Supplier agrees to provide samples quickly", owner: "Supplier", status: "pending_verification", material: false },
  { id: "c-perf", requirement: "Failure to deliver makes the contractor non-responsible and removes it from the bidders list", source: SOL_PDF, page: "7", evidence: "Written supply commitment from the supplier, contingent on award", owner: "Supplier", status: "pending_verification", material: true },
  { id: "c-pastperf", requirement: "Past performance is part of the evaluation", source: SOL_PDF, page: "31", clause: "52.212-2 (DEV)", evidence: "Real past performance only. Never fabricated.", owner: "Owner", status: "pending_verification", material: false },
  { id: "c-individual", requirement: "Individuals (not corporations) must send a W-4; 7.65% added to their price", source: SOL_PDF, page: "31", clause: "BOP 2852.237-78", evidence: "Bidder is a registered business entity", owner: "Owner", status: "pending_verification", material: false },
  { id: "c-doj05", requirement: "DOJ information security clause (applies if DOJ information is handled)", source: SOL_PDF, page: "12–19", clause: "DOJ-05 (APR 2026), DOJ-02", evidence: "Bread supply handles no DOJ information systems; confirm", owner: "Owner", status: "not_applicable", material: false },
  { id: "c-contingent", requirement: "Any fee to a third party that depends on winning must fit the contingent-fee rules", source: "FAR 3.4 / 52.203-5", page: "—", clause: "FAR 52.203-5 (if included)", evidence: "Legal review of any manufacturer sales-partner agreement (Model B)", owner: "Owner", status: "pending_verification", material: false, issue: "52.203-5 is not listed in this solicitation, but the policy in FAR 3.4 still applies. Have any success fee reviewed before signing." },
];

export const AWARDS: AwardRow[] = [
  { piid: "15B50227P00000014", recipient: "Bimbo Bakeries USA, Inc.", amount: 53517.6, start: "2026-11-02", end: "2026-12-31", description: "FY 27 Q1 Bread - hamburger and hot dog buns" },
  { piid: "15B50226P00000270", recipient: "East Baking Company, Inc.", amount: 52136.16, start: "2026-10-01", end: "2026-12-31", description: "FY 27 Q1 Bread" },
  { piid: "15B50226P00000208", recipient: "East Baking Company, Inc.", amount: 82934.72, start: "2026-07-13", end: "2026-09-30", description: "FY26 Q4 Bread" },
  { piid: "15B50226P00000166", recipient: "Bimbo Bakeries USA, Inc.", amount: 91581.3, start: "2026-04-06", end: "2026-06-30", description: "FY 2026 Q3 - Bread" },
  { piid: "15B50226P00000097", recipient: "Bimbo Bakeries USA, Inc.", amount: 45841.5, start: "2026-02-24", end: "2026-03-31", description: "FY26 Q2 - Bread" },
  { piid: "15B50226P00000090", recipient: "Bimbo Bakeries USA, Inc.", amount: 101763.9, start: "2025-10-01", end: "2026-12-31", description: "1st Qtr Bread - correction" },
  { piid: "15B50225P00000220", recipient: "Bimbo Bakeries USA, Inc.", amount: 118737, start: "2025-07-01", end: "2025-09-30", description: "FY25 4th Quarter Bread" },
  { piid: "15B50225P00000162", recipient: "Bimbo Bakeries USA, Inc.", amount: 110194.2, start: "2025-04-01", end: "2025-09-30", description: "FY 2025 3rd Qtr. Bread" },
  { piid: "15B50225P00000186", recipient: "Rainmaker, Inc.", amount: 105956.16, start: "2025-05-12", end: "2025-05-30", description: "FY25 3rd Qtr Kosher", note: "Kosher items; whether bread is included isn't stated" },
  { piid: "15B50226P00000076", recipient: "The B2G Group Corp.", amount: 38844, start: "2026-01-12", end: "2026-01-30", description: "FY26 Q2 - Kosher cereal", note: "Cereal, not bread" },
  { piid: "15B50226P00000094", recipient: "The B2G Group Corp.", amount: 32265, start: "2026-02-17", end: "2026-03-06", description: "FY26 Q2 - Kosher cereal", note: "Cereal, not bread" },
];
export const AWARDS_SOURCE = "USAspending.gov /api/v2/search/spending_by_award, queried 2026-12-12 by award ID. Award totals only: USAspending does not publish unit prices or quantities.";

export const GROK_IMPORT = {
  missionId: "grok-beaumont-incumbents-001",
  url: "https://fcc-beaumont-bread-contract-bakery-ok7v.pages.grok.bot/",
  title: "FCC Beaumont Bread Contract: Bakery Partners & Bid Plan",
  imported: "2026-12-12",
  claims: [
    { claim: "11 prior FCC Beaumont bread/kosher awards (Bimbo, East Baking, Rainmaker, B2G) with amounts and dates", source: "GrokBot report, from USAspending", status: "verified", check: "All 11 award IDs, recipients and amounts match USAspending exactly (2026-12-12)." },
    { claim: "Quotes due 12/15/2026 10:00 AM Central; email, USPS or carrier", source: "GrokBot report (from GovTribe/HigherGov summaries)", status: "verified", check: "Matches solicitation pages 1 and 6–7." },
    { claim: "Lowest price technically acceptable with past performance; single award; samples may be requested", source: "GrokBot report", status: "verified", check: "Matches solicitation pages 7 and 31." },
    { claim: "No set-aside (full and open); non-manufacturer rule does not apply; reseller prime allowed", source: "GrokBot report (report says it could not open the PDF)", status: "conflict", check: "The PDF marks Small Business in block 10 and incorporates 52.219-6 and 52.219-33. Ask the contracting officer before relying on this." },
    { claim: "Size standard 1,000 employees", source: "GrokBot report", status: "unverified", check: "Block 10 shows “Employees” with no number. Check SBA's size standards table for NAICS 311812." },
    { claim: "Dillon Tydlacka phone (972) 352-4536", source: "GrokBot report", status: "unverified", check: "Not in this solicitation or the SAM.gov record. The solicitation says questions are answered in writing only." },
    { claim: "Delivery scheduling contact Maryann Hickey, MOcampo@bop.gov (prior quarter)", source: "GrokBot report", status: "unverified", check: "Not in this solicitation." },
    { claim: "Bimbo quoted $0.2375 per bun and $1.89 per kosher loaf at FDC Houston Q1 FY27 (4 bidders)", source: "GrokBot report (FDC Houston abstract)", status: "unverified", check: "Abstract not found in an official source here. Treat as a reference point, not a verified price." },
    { claim: "Estimated value about $177,000", source: "GrokBot estimate", status: "unverified", check: "An estimate from the unverified Houston prices. Not the government's estimate." },
    { claim: "Supplier contacts (Flowers, Rainmaker, Bimbo, Ben E. Keith, Sysco, US Foods, Pinnacle Baking, East Baking, K&D Harvey, B2G, Wildkale, Breadory Mazz)", source: "GrokBot report (company pages and directories)", status: "unverified", check: "Imported into Suppliers as Discovered. Confirm each contact before outreach." },
  ] satisfies ResearchClaim[],
};

/** Suppliers from the GrokBot report, all "discovered" until a contact and fit are verified. */
export const GROK_SUPPLIERS = [
  { name: "Flowers Baking Co. of Houston (Flowers Foods)", city: "Houston", state: "TX", address: "3000 Washington Ave, Houston, TX 77007", phone: "(713) 869-5701", contact: "Dan Adkins, VP of Distributor Sales, Flowers Foodservice (770-723-8148, Danny.Adkins@flocorp.com)", fit: "Rolls likely; kosher loaf unconfirmed", note: "Large baker: products would not satisfy the nonmanufacturer rule if the set-aside applies.", source: "GrokBot (flowersfoodservice.com/contact-pfg; AllBiz)" },
  { name: "Rainmaker, Inc.", city: "Oakland Park", state: "FL", phone: "(954) 566-8684", contact: "Linda Watson, President", fit: "Reseller with a prior BOP Beaumont kosher award (verified on USAspending)", note: "A possible kosher-line partner or a competitor.", source: "GrokBot (AllBiz, HigherGov)" },
  { name: "Bimbo Bakeries USA — Houston plant", city: "Houston", state: "TX", address: "7300 W Little York Rd, Houston, TX", phone: "(713) 466-4166", contact: "Directory lists a site manager (unverified)", fit: "Incumbent; very likely bids directly", note: "Price to beat, not a likely supplier.", source: "GrokBot (AllBiz, GovTribe)" },
  { name: "Ben E. Keith Foods — Houston", city: "Houston", state: "TX", address: "6720 Commerce Creek Dr, Houston, TX 77040", phone: "713-849-9195", contact: "Jonathan Zmolik (Sales Manager), Brad McCabe (Division Manager)", fit: "Broadline distributor; could source and deliver", source: "GrokBot (benekeith.com)" },
  { name: "Sysco Houston", city: "Houston", state: "TX", address: "10710 Greens Crossing Blvd, Houston, TX 77038", phone: "(713) 672-8080", contact: "Main line only", fit: "Broadline distributor", source: "GrokBot (AllBiz, Sysco careers)" },
  { name: "US Foods — Houston", city: "Houston", state: "TX", address: "111 Alliant Dr, Houston, TX 77032", phone: "281-310-2000", contact: "Branch line only", fit: "Broadline distributor", source: "GrokBot (foodsupplier.net, AllBiz)" },
  { name: "Pinnacle Baking", city: "Central Texas", state: "TX", phone: "(254) 342-7594", contact: "greg@, david@, hector@pinnaclebaking.com (no titles)", fit: "Contract bun manufacturer; whole wheat pan buns and kosher unknown", source: "GrokBot (pinnaclebaking.com)" },
  { name: "East Baking Company, Inc.", city: "Holyoke", state: "MA", phone: "(413) 536-2300", contact: "Company line", fit: "Current incumbent reseller (verified awards)", note: "Likely competitor.", source: "GrokBot (ZoomInfo, SAM)" },
] as const;

export const RFQ_TEMPLATE = {
  subject: "Commercial Bakery Wholesale RFQ — Recurring Federal Supply Opportunity, Beaumont TX",
  body: (greeting: string, extra: string) => `${greeting}

We are preparing a quotation for a federal institutional food supply opportunity in Beaumont, Texas and are seeking qualified commercial bakery partners capable of supporting recurring weekly deliveries.

The anticipated supply period is January 4 through March 31, 2027.

Total requested quantities:
- Whole wheat hamburger rolls: 11,000 packages of 12.
- Whole wheat hot dog rolls: 6,676 packages of 12.
- Certified Kosher Parve whole wheat bread: 1,476,992 one-ounce slices (about 67,136 loaves at 22 slices; loaves 1 to 1.5 lb, whole wheat flour as the first ingredient).

Rolls must meet CID A-A-20053C Type I (enriched, whole wheat, pan baked, sliced, seedless) and be delivered within 48 hours of baking. Deliveries are weekly, FOB destination to 5980 Knauth Road, Beaumont, TX 77705.
${extra}
Please provide information regarding:
1. Wholesale volume pricing (per 12-pack for rolls; per loaf or per slice for the kosher bread), valid for at least 60 days.
2. Available production capacity.
3. Direct delivery capabilities to Beaumont, Texas, and delivery cost.
4. Product specifications and certifications, including your current kosher certificate for the bread.
5. Commercial payment terms.
6. Ability to provide a written supply commitment contingent upon contract award.
7. Your company's size (number of employees) and where the products are baked.

We are interested in establishing long-term supplier relationships for recurring institutional procurement.

Due to the upcoming quotation deadline (Tuesday, December 15, 10:00 AM Central), a response by end of day Monday, December 14 would be appreciated.

Thank you,

Yang Zuo
Contract Atlas
[Verified legal company name and contact information]`,
};

export const CO_EMAIL = {
  subject: "Questions: RFQ 15B50227Q00000017 (FY27 Q2 Bread, FCC Beaumont)",
  body: () => `Mr. Tydlacka,

We intend to quote RFQ 15B50227Q00000017 (FY27 Q2 Bread) and respectfully ask the following questions:

${BEAUMONT.clarifications.map((q, i) => `${i + 1}. ${q.text}`).join("\n\n")}

Thank you for your time.

Yang Zuo
Contract Atlas
[Verified legal company name, UEI and contact information]`,
};
