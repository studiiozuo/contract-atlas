// Sales pipeline state machine, service catalogue and production blueprints.
import { UPWORK_STAGES, type OpportunityCategory, type PipelineStage, type ProjectStage, type TaskKind } from "./types";

/** Allowed Upwork pipeline transitions. Stages that cross the external boundary carry `approval`. */
const NEXT: Record<PipelineStage, PipelineStage[]> = {
  DISCOVERED: ["QUALIFIED"],
  QUALIFIED: ["PROPOSAL_DRAFTED"],
  PROPOSAL_DRAFTED: ["APPROVAL_REQUIRED"],
  APPROVAL_REQUIRED: ["SUBMITTED", "PROPOSAL_DRAFTED"], // approval → operator submits manually; changes → redraft
  SUBMITTED: ["INTERVIEW", "CONTRACTED"],
  INTERVIEW: ["CONTRACTED"],
  CONTRACTED: ["IN_PRODUCTION"],
  IN_PRODUCTION: ["QUALITY_REVIEW"],
  QUALITY_REVIEW: ["DELIVERY_APPROVAL", "IN_PRODUCTION"],
  DELIVERY_APPROVAL: ["DELIVERED", "IN_PRODUCTION"],
  DELIVERED: ["PAYMENT_CONFIRMED"],
  PAYMENT_CONFIRMED: [],
};
/** Transitions that require an approved approval record (human gate). */
export const GATED: Partial<Record<PipelineStage, "proposal_submission" | "contract_acceptance" | "final_delivery">> = {
  SUBMITTED: "proposal_submission",
  CONTRACTED: "contract_acceptance",
  DELIVERED: "final_delivery",
};
export function canTransition(from: PipelineStage, to: PipelineStage, approvedGate: boolean): { ok: boolean; reason?: string } {
  if (!NEXT[from].includes(to)) return { ok: false, reason: `${from} → ${to} is not a valid transition` };
  if (GATED[to] && !approvedGate) return { ok: false, reason: `${to} requires an approved ${GATED[to]}` };
  if (to === "PAYMENT_CONFIRMED") return { ok: true, reason: "Requires a confirmed payment record" };
  return { ok: true };
}
export const stageIndex = (s: PipelineStage) => UPWORK_STAGES.indexOf(s);

// ---------------------------------------------------------------- service catalogue (suggested prices, not expected earnings)
export interface ServiceTemplate {
  id: string;
  name: string;
  priceUsd: number;
  category: OpportunityCategory;
  deliveryDays: number;
  includes: string[];
  blueprint: { kind: TaskKind; title: string; weight: number; dependsOn?: number[] }[];
}

export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  { id: "graphic-50", name: "Graphic design package", priceUsd: 50, category: "graphic_design", deliveryDays: 3, includes: ["2 design concepts", "Brand-aligned palette", "Image-generation prompts", "1 revision"],
    blueprint: [{ kind: "design", title: "Design concepts & palette", weight: 3 }, { kind: "copy", title: "On-image copy", weight: 1 }] },
  { id: "seo-75", name: "SEO audit", priceUsd: 75, category: "seo", deliveryDays: 3, includes: ["Technical & on-page audit", "Keyword opportunities", "Prioritised fix list"],
    blueprint: [{ kind: "research", title: "Site & keyword audit", weight: 3 }, { kind: "copy", title: "Optimisation recommendations", weight: 1, dependsOn: [0] }] },
  { id: "social-100", name: "Social media package", priceUsd: 100, category: "social_media", deliveryDays: 4, includes: ["10 post captions", "Visual concepts", "Posting calendar"],
    blueprint: [{ kind: "copy", title: "Captions & calendar", weight: 2 }, { kind: "design", title: "Visual concepts", weight: 2 }] },
  { id: "research-150", name: "Research report", priceUsd: 150, category: "research", deliveryDays: 4, includes: ["Market or competitor research", "Cited sources", "Executive summary"],
    blueprint: [{ kind: "research", title: "Research & source collection", weight: 3 }, { kind: "copy", title: "Executive summary", weight: 1, dependsOn: [0] }] },
  { id: "landing-300", name: "Landing page", priceUsd: 300, category: "website_development", deliveryDays: 5, includes: ["Page structure & copy", "Responsive HTML/CSS", "Deployment notes"],
    blueprint: [{ kind: "copy", title: "Landing page copy", weight: 2 }, { kind: "design", title: "Layout & UX spec", weight: 2 }, { kind: "development", title: "Build responsive page", weight: 4, dependsOn: [0, 1] }] },
  { id: "website-500", name: "Business website", priceUsd: 500, category: "website_development", deliveryDays: 7, includes: ["Up to 5 pages", "Copy", "Responsive build", "Basic SEO"],
    blueprint: [{ kind: "research", title: "Competitor & keyword brief", weight: 1 }, { kind: "copy", title: "Site copy (5 pages)", weight: 3, dependsOn: [0] }, { kind: "design", title: "Site map & layouts", weight: 2 }, { kind: "development", title: "Build website", weight: 6, dependsOn: [1, 2] }] },
  { id: "ecom-750", name: "E-commerce website", priceUsd: 750, category: "ecommerce", deliveryDays: 10, includes: ["Storefront setup plan", "Product page templates", "Product copy", "Conversion review"],
    blueprint: [{ kind: "design", title: "Storefront UX", weight: 2 }, { kind: "copy", title: "Product descriptions", weight: 2 }, { kind: "development", title: "Storefront build & config", weight: 6, dependsOn: [0, 1] }] },
  { id: "automation-1000", name: "Business automation", priceUsd: 1000, category: "ai_automation", deliveryDays: 10, includes: ["Process mapping", "n8n workflow export", "Documentation & handover"],
    blueprint: [{ kind: "research", title: "Process mapping", weight: 2 }, { kind: "automation", title: "Automation workflow build", weight: 6, dependsOn: [0] }, { kind: "copy", title: "Runbook", weight: 1, dependsOn: [1] }] },
  { id: "agents-2500", name: "Custom AI agent system", priceUsd: 2500, category: "ai_automation", deliveryDays: 21, includes: ["Agent architecture", "Implementation", "Evaluation set", "Documentation"],
    blueprint: [{ kind: "research", title: "Requirements & architecture", weight: 2 }, { kind: "automation", title: "Agent orchestration", weight: 6, dependsOn: [0] }, { kind: "development", title: "Interface & integration", weight: 5, dependsOn: [0] }, { kind: "data", title: "Evaluation dataset", weight: 2, dependsOn: [1] }] },
];
export const templateById = (id: string) => SERVICE_TEMPLATES.find((t) => t.id === id);

/** Generic blueprint by category for marketplace contracts without a template. */
export function blueprintFor(category: OpportunityCategory): ServiceTemplate["blueprint"] {
  const t = SERVICE_TEMPLATES.find((s) => s.category === category);
  if (t) return t.blueprint;
  const map: Partial<Record<OpportunityCategory, TaskKind>> = { data_entry: "data", business_intelligence: "data", copywriting: "copy", video_production: "design" };
  return [{ kind: map[category] ?? "research", title: "Produce deliverable", weight: 3 }];
}

/** The 16-step production engine, as project stages (for the timeline UI). */
export const PRODUCTION_STEPS: { step: number; label: string; stage: ProjectStage }[] = [
  { step: 1, label: "Receive confirmed order", stage: "received" },
  { step: 2, label: "Extract requirements", stage: "requirements" },
  { step: 3, label: "Verify client authorization for AI-assisted work", stage: "authorization" },
  { step: 4, label: "Estimate operating costs", stage: "estimating" },
  { step: 5, label: "Create project plan", stage: "planning" },
  { step: 6, label: "Divide into subtasks", stage: "planning" },
  { step: 7, label: "Assign subtasks to agents", stage: "planning" },
  { step: 8, label: "Execute tasks (isolated)", stage: "in_production" },
  { step: 9, label: "Store intermediate deliverables", stage: "in_production" },
  { step: 10, label: "Automated quality checks", stage: "quality_review" },
  { step: 11, label: "Request revisions where necessary", stage: "revision" },
  { step: 12, label: "Compile final deliverable", stage: "compiling" },
  { step: 13, label: "Generate client documentation", stage: "documentation" },
  { step: 14, label: "Request delivery approval", stage: "delivery_approval" },
  { step: 15, label: "Reconcile confirmed payment", stage: "paid" },
  { step: 16, label: "Award agent experience points", stage: "paid" },
];

/** Per-category API cost estimate for a project, from blueprint weights (USD). Clearly an estimate. */
export function estimateProjectCost(blueprint: ServiceTemplate["blueprint"], perWeightUsd = 0.12) {
  return Math.round(blueprint.reduce((a, b) => a + b.weight, 0) * perWeightUsd * 100) / 100;
}
