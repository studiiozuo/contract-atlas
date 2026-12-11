/**
 * How to bid on a federal supply solicitation: the general steps, the blocks of the standard
 * commercial-item form (SF 1449) a bidder fills in, and per-notice hints (who may bid, where
 * the bid usually goes). Every solicitation's own instructions win over this guide.
 */

export interface BidStep { n: number; title: string; time: string; body: string; doThis: string[]; link?: { label: string; href: string } }

export const BID_STEPS: BidStep[] = [
  {
    n: 1, title: "Register your business in SAM.gov", time: "Once · allow 2–4 weeks",
    body: "Every federal bidder needs an active SAM.gov entity registration and a Unique Entity ID (UEI). It is free. Never pay a third party for it.",
    doThis: ["Create a Login.gov account, then sign in to SAM.gov", "Register your entity: legal name, address, bank account for payments, NAICS codes", "Fill in the representations and certifications (they answer FAR 52.212-3 for every bid)", "Renew every 12 months"],
    link: { label: "SAM.gov entity registration", href: "https://sam.gov/content/entity-registration" },
  },
  {
    n: 2, title: "Check that you can bid", time: "5 minutes",
    body: "Look at the set-aside, the response deadline and where the goods must be delivered before you spend time on a quote.",
    doThis: ["Set-aside: see “Who can bid” on the contract card", "Small-business set-asides: you must be small under the size standard for the notice’s NAICS code", "HUBZone, SDVOSB, WOSB and 8(a) set-asides need the matching SBA certification", "Note the deadline and its time zone"],
    link: { label: "SBA size standards", href: "https://www.sba.gov/federal-contracting/contracting-guide/size-standards" },
  },
  {
    n: 3, title: "Download and read the solicitation", time: "30–60 minutes",
    body: "Open the notice on SAM.gov and download everything under “Attachments/Links”. The notice text says how to submit and what to include.",
    doThis: ["Find the form: usually SF 1449 (commercial items), sometimes SF 18 (quotes) or SF 33", "Read the instructions to offerors (FAR 52.212-1 or an addendum) and how bids are judged (52.212-2: lowest price, or best value)", "Read the item description: part number, specification, brand name or equal, quantity, unit", "Check for amendments; you must acknowledge each one"],
  },
  {
    n: 4, title: "Ask questions early", time: "Before the question deadline",
    body: "Email the contracting officer or specialist named on the notice. Quote the solicitation number in the subject line.",
    doThis: ["Ask only what the documents don’t answer", "Watch SAM.gov for an amendment with the answers"],
  },
  {
    n: 5, title: "Get supplier quotes and price it", time: "1–5 days",
    body: "Price each line item (CLIN). Delivery is usually FOB destination: your price includes shipping to the address in the solicitation.",
    doThis: ["Get written quotes from manufacturers or distributors", "Check country of origin rules (Buy American or Trade Agreements clauses)", "Add shipping, packaging and marking costs (DoD often needs MIL-STD-129 labels)", "Confirm you can meet the delivery date"],
  },
  {
    n: 6, title: "Fill in the form", time: "1–2 hours",
    body: "On an SF 1449, fill the blocks marked on the form diagram below. Leave the government’s blocks empty.",
    doThis: ["Block 17a: your company name, address, phone and UEI", "Blocks 19–24: unit price and total for each item (the government fills items, quantity and unit)", "Blocks 30a–30c: signature, name and title, date", "Acknowledge every amendment (on the form or an SF 30)", "Attach what the instructions ask for: spec sheets, part numbers, delivery time"],
  },
  {
    n: 7, title: "Submit before the deadline", time: "Allow a day’s margin",
    body: "Submit exactly the way the notice says. Late bids are usually rejected. Keep the confirmation.",
    doThis: ["DLA: most quotes go through DLA’s bid board, DIBBS", "Other DoD offices: often the PIEE Solicitation Module or email", "Civilian agencies: usually email to the contracting officer, or the portal the notice names", "Save the email receipt or confirmation number"],
    link: { label: "DLA DIBBS", href: "https://www.dibbs.bsm.dla.mil/" },
  },
  {
    n: 8, title: "If you win: deliver and get paid", time: "After award",
    body: "Ship to the address and date in the award, then invoice electronically.",
    doThis: ["DoD: invoice in PIEE (Wide Area Workflow)", "Most civilian agencies: Treasury’s Invoice Processing Platform (IPP) or the system the award names", "Unsuccessful? You can ask the contracting officer for a debriefing on larger buys"],
    link: { label: "PIEE", href: "https://piee.eb.mil/" },
  },
];

/** SF 1449 blocks: who fills each one. Drawn as a simplified form diagram. */
export interface FormBlock { id: string; label: string; you: boolean; span: number; hint?: string }
export const SF1449_ROWS: FormBlock[][] = [
  [{ id: "1–4", label: "Requisition #, contract #, award date, order #", you: false, span: 2 }, { id: "5", label: "Solicitation # · copy this onto every page you send", you: false, span: 1, hint: "Use in emails" }, { id: "7–8", label: "Contact for information · offer due date and time", you: false, span: 1, hint: "Your deadline" }],
  [{ id: "9", label: "Issued by (contracting office)", you: false, span: 2 }, { id: "10", label: "Set-aside · NAICS · size standard", you: false, span: 2, hint: "Can you bid?" }],
  [{ id: "17a", label: "Contractor / offeror: your company name, address, phone, UEI", you: true, span: 2 }, { id: "18a", label: "Payment will be made by (government)", you: false, span: 2 }],
  [{ id: "19–22", label: "Item #, supplies, quantity, unit (filled by the government)", you: false, span: 2 }, { id: "23", label: "Unit price", you: true, span: 1 }, { id: "24", label: "Amount (qty × unit price)", you: true, span: 1 }],
  [{ id: "27a–b", label: "Clauses incorporated by reference", you: false, span: 2, hint: "Read them" }, { id: "29", label: "Award of contract (government)", you: false, span: 2 }],
  [{ id: "30a", label: "Signature of offeror", you: true, span: 2 }, { id: "30b", label: "Name and title of signer", you: true, span: 1 }, { id: "30c", label: "Date signed", you: true, span: 1 }],
];

/** SAM.gov's set-aside text, or undefined when there is none ("No Set aside used"). */
export function realSetAside(x?: string | null): string | undefined {
  const s = x?.trim();
  return s && !/^no set.?aside/i.test(s) ? s : undefined;
}

/** Who may bid, in plain words, from SAM.gov's set-aside text. */
export function whoCanBid(setAside?: string): string {
  const s = (setAside ?? "").toLowerCase();
  if (!s || /no set aside/.test(s)) return "Any registered business (no set-aside)";
  if (/sole source/.test(s)) return "Sole source: meant for one named company; others can only send a capability statement";
  if (/hubzone/.test(s)) return "SBA-certified HUBZone small businesses only";
  if (/service-disabled|sdvosb/.test(s)) return "SBA-certified service-disabled veteran-owned small businesses only";
  if (/economically disadvantaged women|edwosb/.test(s)) return "SBA-certified economically disadvantaged women-owned small businesses only";
  if (/women|wosb/.test(s)) return "SBA-certified women-owned small businesses only";
  if (/8\(a\)|8a/.test(s)) return "SBA 8(a) program participants only";
  if (/indian/.test(s)) return "Indian-owned small businesses (Indian Small Business Economic Enterprises) only";
  if (/partial/.test(s)) return "Partly reserved for small businesses; the rest open to all";
  if (/small business/.test(s)) return "Small businesses only (small under this NAICS code’s size standard)";
  return setAside ?? "See the notice";
}

/** Where the bid usually goes. A hint only: the notice's own instructions decide. */
export function submitVia(i: { agency?: string; dept?: string; title?: string }): string {
  const a = `${i.agency ?? ""} ${i.dept ?? ""}`;
  if (/defense logistics/i.test(a)) return "Usually DLA’s DIBBS bid board (dibbs.bsm.dla.mil): search the solicitation number. Check the notice.";
  if (/defense|army|navy|air force|marine/i.test(a)) return "Often the PIEE Solicitation Module or email to the contracting officer. The notice says which.";
  return "Usually email to the contracting officer, or the portal the notice names. Check the notice.";
}
