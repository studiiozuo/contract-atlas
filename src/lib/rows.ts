// Flat row shape shared by server pages and client tables.
import type { ScoredOpportunity } from "./services";
import type { BuyerType, PipelineStage, VerificationClass } from "./types";
import type { Tier } from "./engine/scoring";

export interface OppRow {
  id: string;
  title: string;
  solicitationNumber?: string;
  buyer: string;
  buyerType: BuyerType;
  militaryBranch?: string;
  state?: string;
  category: string;
  naics?: string;
  psc?: string;
  setAside?: string;
  contractType?: string;
  verificationClass: VerificationClass;
  status: string;
  score: number;
  tier: Tier;
  confidence: number;
  confidenceLabel: string;
  eligibility: string;
  actionable: boolean;
  gates: string[];
  publishedValue?: number;
  publishedBasis?: string;
  revenue: number;
  /** null when costs are unknown */
  profit: number | null;
  peakWC: number;
  capitalEfficiency: number | null;
  expectedValue: number | null;
  capabilityRatio: number;
  competition: string;
  deadline?: string;
  discoveredAt: string;
  source: string;
  sourceUrl?: string;
  lastVerifiedAt?: string;
  recommendation: string;
  pipelineStage?: PipelineStage;
  saved?: boolean;
  isSample?: boolean;
  restricted?: boolean;
  quoteVerified: boolean;
}

export function toRow({ opp, score }: ScoredOpportunity): OppRow {
  const f = score.financial;
  return {
    id: opp.id,
    title: opp.title,
    solicitationNumber: opp.solicitationNumber,
    buyer: opp.buyer,
    buyerType: opp.buyerType,
    militaryBranch: opp.militaryBranch,
    state: opp.state,
    category: opp.category,
    naics: opp.naics,
    psc: opp.psc,
    setAside: opp.setAside,
    contractType: opp.contractType,
    verificationClass: opp.verificationClass,
    status: opp.status,
    score: score.total,
    tier: score.tier,
    confidence: score.confidence,
    confidenceLabel: score.confidenceLabel,
    eligibility: score.eligibility,
    actionable: score.actionable,
    gates: score.gates.map((g) => `${g.severity === "block" ? "⛔" : "⚠"} ${g.message}`),
    publishedValue: opp.publishedValue?.amount,
    publishedBasis: opp.publishedValue?.basis,
    revenue: f.revenue,
    profit: f.costsKnown ? f.contributionProfit : null,
    peakWC: f.peakWorkingCapital,
    capitalEfficiency: f.costsKnown ? f.capitalEfficiency : null,
    expectedValue: f.costsKnown ? f.expectedValue : null,
    capabilityRatio: score.components.find((c) => c.key === "capability")?.ratio ?? 0,
    competition: opp.signals.competition,
    deadline: opp.deadline,
    discoveredAt: opp.discoveredAt,
    source: opp.source,
    // Older records hold SAM.gov's signed-in workspace link; show the public notice page instead.
    sourceUrl: opp.sourceUrl?.replace(/^https:\/\/sam\.gov\/workspace\/contract\/opp\//, "https://sam.gov/opp/"),
    lastVerifiedAt: opp.lastVerifiedAt,
    recommendation: score.recommendation,
    pipelineStage: opp.pipelineStage,
    saved: opp.saved,
    isSample: opp.isSample,
    restricted: opp.signals.restricted,
    quoteVerified: opp.financial.supplierQuoteVerified,
  };
}
