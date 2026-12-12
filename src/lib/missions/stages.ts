/** Shared by server and client. */
export const SUPPLIER_STATUSES = ["discovered", "contact_verified", "qualification_pending", "qualified", "quote_received", "approved", "rejected"] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

export const STAGES = [
  "Opportunity discovered", "Initial qualification", "Solicitation downloaded", "Incumbent research", "Supplier discovery",
  "Supplier qualification", "Supplier RFQ drafted", "Supplier RFQ approved", "Supplier RFQ sent", "Supplier response received",
  "Negotiation", "Supplier commitment verified", "Compliance review", "Financial modeling", "Funding feasibility verified",
  "Quotation prepared", "Quality assurance", "Owner approval", "Bid submitted", "Award pending", "Won or lost",
  "Purchase order preparation", "Production", "Delivery", "Government invoice accepted", "Payment received", "Contract completed",
] as const;

