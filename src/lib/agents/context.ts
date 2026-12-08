import "server-only";
import type { AgentRun, Finding, Opportunity } from "../types";
import type { AiUsage } from "../ai/claude";
import { db, newId } from "../db";
import { getActiveProfile } from "../services";

export interface AgentContext {
  run: AgentRun;
  log: (level: "info" | "warn" | "error", message: string) => void;
  track: (u: AiUsage) => void;
  finding: () => void;
}

export type HandlerResult = { output?: unknown; awaitingApproval?: boolean } | void;
export type Handler = (input: Record<string, unknown>, ctx: AgentContext) => Promise<HandlerResult>;

export async function addFinding(ctx: AgentContext, f: Omit<Finding, "id" | "at" | "agentId" | "runId">) {
  const finding: Finding = { id: newId("fnd_"), at: new Date().toISOString(), agentId: ctx.run.agentId, runId: ctx.run.id, ...f };
  await db.upsert("findings", finding);
  ctx.finding();
  return finding;
}

export async function requireOpportunity(input: Record<string, unknown>): Promise<Opportunity> {
  const id = String(input.opportunityId ?? "");
  const opp = id ? await db.get<Opportunity>("opportunities", id) : null;
  if (!opp) throw new Error("opportunityId is required and must exist");
  return opp;
}

/** Hard stop before any AI call on restricted content. */
export function assertAiAllowed(opp: Opportunity) {
  if (opp.signals.restricted) throw new Error(`Restricted opportunity (${opp.signals.restrictedReason}); excluded from AI processing. Review manually on the official source.`);
}

export async function profileSummary() {
  const p = await getActiveProfile();
  return {
    profile: p,
    text: [
      `Company: ${p.name} (${p.entityType}), ${p.location}. Employees: ${p.employees}.`,
      `Industries: ${p.industries.join(", ") || "not set"}. NAICS: ${p.naicsCodes.join(", ") || "not set"}.`,
      `Products/services: ${p.productsServices || "not set"}`,
      `Capabilities: ${p.capabilities.join("; ") || "not set"}`,
      `Service area: ${p.serviceArea.join(", ")}`,
      `SAM registration: ${p.samRegistered.verified ? "verified" : "NOT verified"}. UEI: ${p.uei ?? "none"}. CAGE: ${p.cageCode ?? "none"}.`,
      `Designations: ${p.designations.map((d) => `${d.name}${d.verified ? " (verified)" : " (unverified)"}`).join(", ") || "none"}`,
      `Certifications: ${p.certifications.map((d) => `${d.name}${d.verified ? " (verified)" : " (unverified)"}`).join(", ") || "none"}`,
      `Insurance: GL $${p.insurance.generalLiability.toLocaleString()}, PL $${p.insurance.professionalLiability.toLocaleString()} (${p.insurance.verified ? "verified" : "unverified"}). Bonding capacity $${p.bondingCapacity.toLocaleString()}.`,
      `Past performance: ${p.pastPerformance.map((x) => `${x.title} for ${x.customer} ${x.year} $${x.value.toLocaleString()}${x.verified ? "" : " (unverified)"}`).join("; ") || "NONE on file"}`,
      `Production capacity: ${p.productionCapacity || "not set"}. Supplier relationships: ${p.supplierRelationships.join(", ") || "none"}.`,
      `Available cash $${p.availableCash.toLocaleString()}, max working capital $${p.maxWorkingCapital.toLocaleString()}.`,
    ].join("\n"),
  };
}

export function oppSummary(o: Opportunity) {
  return [
    `Title: ${o.title}`,
    `Solicitation #: ${o.solicitationNumber ?? "n/a"} | Buyer: ${o.buyer}${o.subAgency ? ` / ${o.subAgency}` : ""} (${o.buyerType})`,
    `Class: ${o.verificationClass} | Status: ${o.status} | Notice: ${o.noticeType}`,
    `NAICS: ${o.naics ?? "n/a"} | PSC: ${o.psc ?? "n/a"} | Set-aside: ${o.setAside ?? "none"} | Place: ${o.placeOfPerformance ?? "n/a"}`,
    `Posted: ${o.postedDate ?? "n/a"} | Deadline: ${o.deadline ?? "n/a"}`,
    `Published value: ${o.publishedValue ? `$${o.publishedValue.amount.toLocaleString()} (${o.publishedValue.basis})` : "not published"}`,
    `Source: ${o.sourceUrl ?? o.source}`,
    `Description: ${o.description.slice(0, 6000) || "(none stored)"}`,
  ].join("\n");
}

/** Lexical retrieval over stored public document text (pgvector search is used when embeddings exist). */
export function retrieveChunks(o: Opportunity, query: string, k = 8, size = 1500): { doc: string; text: string }[] {
  const q = new Set(query.toLowerCase().split(/\W+/).filter((t) => t.length > 3));
  const chunks: { doc: string; text: string; score: number }[] = [];
  for (const d of o.documents) {
    if (!d.text) continue;
    for (let i = 0; i < d.text.length; i += size) {
      const text = d.text.slice(i, i + size);
      const toks = text.toLowerCase().split(/\W+/);
      const score = toks.reduce((a, t) => a + (q.has(t) ? 1 : 0), 0);
      chunks.push({ doc: d.name, text, score });
    }
  }
  return chunks.sort((a, b) => b.score - a.score).slice(0, k);
}
