import "server-only";
// PixelSpun production engine: orchestration, task execution, approvals, reconciliation and progression.
import { grokChat, grokConfig, grokConfigured, projectCost, simulatedDraft, type GrokResult } from "./grok";
import { audit, emit, ensureBootstrap, getAgents, getDepartments, getSettings, notify, saveSettings, SYSTEM } from "./ops";
import { blueprintFor, estimateProjectCost, templateById } from "./pipeline";
import { canExecuteInternal, checkSpend, dailyCap, dayKey, decideExternalAction, isAgentRunnable, validatePromptRevision, wrapUntrusted } from "./policy";
import { GUARDRAILS as GUARDRAILS_REF } from "./roster";
import { approvalXpReason, eligibleLevel, evaluateAchievements, firstPassStreak, hqLevelFor, levelInfo, qualityScore, xpAward } from "./progression";
import { automatedChecks, chooseAgent, contentHash, qaScore, stateForKind } from "./qa";
import { complianceCheck, marketplaceFee, scoreOpportunity } from "./scoring";
import { attributeRevenue, isCollected } from "./finance";
import { completeJob, enqueue, failJob, LEASE_SECONDS } from "./queue";
import { newId, nowIso, type PwStore } from "./store";
import type {
  Agent, AgentAchievement, AgentPromotion, AgentTraining, ApiUsage, Approval, ApprovalKind, Client, Contract, Deliverable, HeadquartersUpgrade,
  Job, Opportunity, Order, Payment, Project, ProjectStage, Proposal, QualityReview, Refund, Task, XpReason, XpTransaction,
} from "./types";

// ================================================================ approvals
export async function requestApproval(store: PwStore, a: { kind: ApprovalKind; title: string; summary: string; payload?: Record<string, unknown>; requestedBy: string; entityId?: string }) {
  const pending = (await store.list<Approval>("approvals")).find((x) => x.status === "pending" && x.kind === a.kind && x.entityId && x.entityId === a.entityId);
  if (pending) return pending; // never duplicate an open request
  const rec: Approval = { id: newId("apr_"), payload: {}, ...a, status: "pending", createdAt: nowIso() };
  await store.upsert("approvals", rec);
  await notify(store, { type: "approval", title: `Approval required: ${a.title}`, body: a.summary.slice(0, 200), href: "/workforce/approvals" });
  if (a.requestedBy.startsWith("GROK-")) await emit(store, { agentId: a.requestedBy, type: "awaiting_approval", state: "waiting_approval", message: a.title, simulated: store.env === "demo" });
  return rec;
}

export async function decideApproval(store: PwStore, id: string, decision: "approved" | "rejected" | "changes_requested", actor: string, note?: string) {
  const a = await store.get<Approval>("approvals", id);
  if (!a) throw new Error("Approval not found");
  if (a.status !== "pending") throw new Error(`Approval already ${a.status}`);
  const next: Approval = { ...a, status: decision, decidedBy: actor, decisionNote: note, decidedAt: nowIso() };
  await store.upsert("approvals", next);
  await audit(store, actor, `approval.${decision}`, "approvals", id, `${a.kind}: ${a.title}${note ? ` — ${note}` : ""}`);
  await applyApprovalEffects(store, next, actor);
  return next;
}

/** What happens after a human decides. Approval never silently performs an external action without an authorized integration. */
async function applyApprovalEffects(store: PwStore, a: Approval, actor: string) {
  const ok = a.status === "approved";
  switch (a.kind) {
    case "proposal_submission": {
      const p = a.entityId ? await store.get<Proposal>("proposals", a.entityId) : null;
      if (!p) return;
      // No marketplace integration supports automated submission: the operator submits manually, then marks it submitted.
      await store.upsert("proposals", { ...p, stage: ok ? "APPROVAL_REQUIRED" : "PROPOSAL_DRAFTED", approvalId: a.id });
      if (ok) await notify(store, { type: "proposal", title: "Proposal approved — submit it on the marketplace", body: "Copy the approved proposal, submit it yourself, then mark it Submitted.", href: "/workforce/upwork" });
      return;
    }
    case "contract_acceptance": {
      const c = a.entityId ? await store.get<Contract>("contracts", a.entityId) : null;
      if (!c || !ok) return;
      await store.upsert("contracts", { ...c, status: "active", signedAt: nowIso() });
      if (c.proposalId) {
        const p = await store.get<Proposal>("proposals", c.proposalId);
        if (p) await store.upsert("proposals", { ...p, stage: "CONTRACTED", outcome: "won" });
      }
      await startProjectFromContract(store, c.id, actor);
      return;
    }
    case "client_authorization": {
      const pr = a.entityId ? await store.get<Project>("projects", a.entityId) : null;
      if (!pr) return;
      if (ok) {
        const cl = await store.get<Client>("clients", pr.clientId);
        if (cl) await store.upsert("clients", { ...cl, aiAssistanceAuthorized: true });
        await advanceProject(store, pr.id, actor);
      } else await setStage(store, pr, "cancelled", "Client did not authorize AI-assisted fulfillment");
      return;
    }
    case "final_delivery": {
      const pr = a.entityId ? await store.get<Project>("projects", a.entityId) : null;
      if (!pr) return;
      if (!ok) {
        await setStage(store, { ...pr, revisionCount: pr.revisionCount + 1 }, "revision", `Delivery returned: ${a.decisionNote ?? "changes requested"}`);
        await requeueProjectForRevision(store, pr, a.decisionNote ?? "Operator requested changes");
        return;
      }
      const delivered = { ...pr, deliveredAt: nowIso() };
      await setStage(store, delivered, "delivered", "Delivery approved. Operator delivers on the marketplace/portal.");
      // Approved-task XP is granted once the human approves the delivery (verified event).
      const tasks = (await store.list<Task>("tasks")).filter((t) => t.projectId === pr.id && t.status === "approved");
      for (const t of tasks) if (t.agentId) await awardXp(store, t.agentId, approvalXpReason(t.kind), t.id);
      if (pr.orderId) {
        const o = await store.get<Order>("orders", pr.orderId);
        if (o) await store.upsert("orders", { ...o, status: "delivered", messages: [...o.messages, { from: "pixelspun", body: "Your deliverables are ready for review in this portal.", at: nowIso() }] });
      }
      await notify(store, { type: "task", title: `Delivered: ${pr.title}`, body: "Awaiting confirmed payment for reconciliation.", href: `/workforce/projects?id=${pr.id}` });
      return;
    }
    case "api_overage": {
      if (!ok) return;
      const s = await getSettings(store);
      const day = String(a.payload.day ?? dayKey());
      const extra = Number(a.payload.amountUsd ?? 5);
      await saveSettings(store, { apiCapOverrides: { ...s.apiCapOverrides, [day]: (s.apiCapOverrides[day] ?? 0) + extra } }, actor);
      // Resume tasks that were blocked by the cap.
      for (const t of (await store.list<Task>("tasks")).filter((t) => t.status === "blocked" && t.error?.startsWith("Daily API cap"))) {
        await store.upsert("tasks", { ...t, status: "pending", error: undefined });
        await enqueueTask(store, t, `cap:${a.id}`);
      }
      return;
    }
    case "agent_activation": {
      if (!ok || !a.entityId) return;
      const ag = await store.get<Agent>("agents", a.entityId);
      if (ag) {
        await store.upsert("agents", { ...ag, enabled: true });
        await emit(store, { agentId: ag.id, type: "resumed", state: "idle", message: "Activated by CEO", simulated: false });
      }
      return;
    }
    case "permission_change": {
      if (!ok || !a.entityId) return;
      const ag = await store.get<Agent>("agents", a.entityId);
      const patch = a.payload.patch as Partial<Agent> | undefined;
      if (ag && patch) await store.upsert("agents", { ...ag, ...patch, id: ag.id });
      return;
    }
    case "prompt_deployment": {
      if (!a.entityId) return;
      const tr = await store.get<AgentTraining>("agent_training", a.entityId);
      if (!tr) return;
      await store.upsert("agent_training", { ...tr, status: ok ? "deployed" : "rejected" });
      if (ok && tr.proposedPrompt) {
        const ag = await store.get<Agent>("agents", tr.agentId);
        if (ag && validatePromptRevision(tr.proposedPrompt, GUARDRAILS_REF).ok) await store.upsert("agents", { ...ag, systemPrompt: tr.proposedPrompt, promptVersion: ag.promptVersion + 1 });
      }
      return;
    }
    case "client_message": {
      if (!ok) return;
      const orderId = a.payload.orderId as string | undefined;
      if (orderId) {
        const o = await store.get<Order>("orders", orderId);
        if (o) await store.upsert("orders", { ...o, messages: [...o.messages, { from: "pixelspun", body: String(a.payload.body ?? ""), at: nowIso() }] });
      }
      return;
    }
    default:
      return; // purchase, customer_deployment, confidential_access: recorded decision; operator performs the action.
  }
}

// ================================================================ opportunities & proposals
export async function ingestOpportunity(store: PwStore, input: Omit<Opportunity, "id" | "complianceStatus" | "complianceNotes" | "assignedAgents" | "saved" | "status" | "discoveredAt">) {
  await ensureBootstrap(store);
  const c = complianceCheck(input);
  const o: Opportunity = { ...input, id: newId("opp_"), complianceStatus: c.status, complianceNotes: c.notes, assignedAgents: [], saved: false, status: "new", discoveredAt: nowIso() };
  const agents = await getAgents(store);
  const s = await getSettings(store);
  const score = scoreOpportunity(o, agents, s.fees);
  o.assignedAgents = score.matchedAgents.slice(0, 3);
  await store.upsert("opportunities", o);
  await audit(store, "GROK-003", `compliance.${c.status}`, "opportunities", o.id, c.notes.join("; ") || "No issues");
  if (score.eligible && score.total >= 60) await notify(store, { type: "opportunity", title: `Qualified opportunity (${score.total}/100)`, body: o.title, href: `/workforce/radar?id=${o.id}` });
  return { opportunity: o, score };
}

export async function draftProposal(store: PwStore, opportunityId: string) {
  const o = await store.get<Opportunity>("opportunities", opportunityId);
  if (!o) throw new Error("Opportunity not found");
  if (o.complianceStatus !== "cleared") throw new Error(`Compliance status is ${o.complianceStatus} — resolve it before drafting`);
  return enqueue(store, "draft_proposal", { opportunityId }, `proposal:${opportunityId}`);
}

async function runDraftProposal(store: PwStore, opportunityId: string) {
  const o = await store.get<Opportunity>("opportunities", opportunityId);
  if (!o) throw new Error("Opportunity not found");
  const agents = await getAgents(store);
  const s = await getSettings(store);
  const preferred = o.marketplace === "fiverr" ? "GROK-004" : o.marketplace === "upwork" ? "GROK-005" : "GROK-007";
  const agent = agents.find((a) => a.id === preferred && a.enabled && !a.paused) ?? agents.find((a) => a.id === "GROK-007" && a.enabled && !a.paused);
  if (!agent) throw new Error("No active sales agent available");
  const needsInput: string[] = [];
  if (!s.qualifications.length) needsInput.push("Operator qualifications (Settings → Credentials & portfolio)");
  if (!s.portfolio.length) needsInput.push("Real portfolio items (Settings → Credentials & portfolio)");
  const score = scoreOpportunity(o, agents, s.fees);
  const user = [
    `Draft a proposal for this ${o.marketplace} listing. Address each client requirement specifically. Price: $${o.budgetUsd}.`,
    `Our verified qualifications (use ONLY these): ${s.qualifications.join("; ") || "[none supplied — write [NEEDS INPUT: qualifications]]"}`,
    `Our real portfolio (use ONLY these): ${s.portfolio.map((p) => `${p.title} ${p.url}`).join("; ") || "[none supplied — do not mention past work]"}`,
    `Disclose that the work is AI-assisted with human review.`,
    wrapUntrusted("listing", `${o.title}\n${o.description}\nRequirements:\n- ${o.clientRequirements.join("\n- ")}`),
  ].join("\n\n");
  const r = await generate(store, agent, `Proposal: ${o.title}`, "sales", o.clientRequirements, user, undefined);
  const p: Proposal = {
    id: newId("prp_"), opportunityId: o.id, marketplace: o.marketplace, agentId: agent.id, coverLetter: r.text, priceUsd: o.budgetUsd,
    connectsCost: o.marketplace === "upwork" ? Math.min(16, Math.max(2, Math.round(o.budgetUsd / 100))) : 0,
    portfolioItems: s.portfolio.map((x) => x.title), needsInput, stage: "PROPOSAL_DRAFTED", createdAt: nowIso(),
  };
  await store.upsert("proposals", p);
  await store.upsert("opportunities", { ...o, status: "qualified" });
  await notify(store, { type: "proposal", title: "Proposal draft completed", body: o.title, href: o.marketplace === "fiverr" ? "/workforce/fiverr" : "/workforce/upwork" });
  const d = decideExternalAction("submit_proposal", { mode: s.mode, globalPause: s.globalPause, automationScopes: s.automationScopes, integrationSupports: false, marketplace: o.marketplace });
  if (d.allowed) {
    const ap = await requestApproval(store, { kind: "proposal_submission", title: `Submit proposal: ${o.title}`, summary: `${o.marketplace} · $${o.budgetUsd} · est. profit $${score.profit.profitUsd}${needsInput.length ? ` · NEEDS INPUT: ${needsInput.join(", ")}` : ""}`, payload: { coverLetter: r.text, simulated: r.simulated }, requestedBy: agent.id, entityId: p.id });
    await store.upsert("proposals", { ...p, stage: "APPROVAL_REQUIRED", approvalId: ap.id });
  }
  return p;
}

/** Operator confirms they submitted on the marketplace (only after approval). */
export async function markProposalSubmitted(store: PwStore, proposalId: string, actor: string) {
  const p = await store.get<Proposal>("proposals", proposalId);
  if (!p) throw new Error("Proposal not found");
  const ap = p.approvalId ? await store.get<Approval>("approvals", p.approvalId) : null;
  if (ap?.status !== "approved") throw new Error("Proposal submission has not been approved");
  await store.upsert("proposals", { ...p, stage: "SUBMITTED", submittedAt: nowIso() });
  if (p.connectsCost) {
    const s = await getSettings(store);
    await store.upsert("expenses", { id: newId("exp_"), category: "marketplace_connects", amountUsd: Math.round(p.connectsCost * s.fees.upworkConnectUsd * 100) / 100, description: `${p.connectsCost} Connects: proposal ${p.id}`, at: nowIso() });
  }
  await audit(store, actor, "proposal.submitted_manually", "proposals", p.id);
}

/** Record a contract offer (from a marketplace or direct client). Acceptance always requires approval. */
export async function recordContractOffer(store: PwStore, input: { clientName: string; clientEmail?: string; marketplace: Contract["marketplace"]; title: string; valueUsd: number; dueAt?: string; proposalId?: string; opportunityId?: string; aiAssistanceAuthorized: boolean; requirements?: string[]; category?: Opportunity["category"] }) {
  const client: Client = { id: newId("cli_"), name: input.clientName, email: input.clientEmail, marketplace: input.marketplace, aiAssistanceAuthorized: input.aiAssistanceAuthorized, confidential: false, createdAt: nowIso() };
  await store.upsert("clients", client);
  const c: Contract = {
    id: newId("ctr_"), clientId: client.id, opportunityId: input.opportunityId, proposalId: input.proposalId, marketplace: input.marketplace, title: input.title, valueUsd: input.valueUsd,
    status: "pending_acceptance", dueAt: input.dueAt, milestones: [{ id: newId("ms_"), title: "Full delivery", amountUsd: input.valueUsd, status: "pending" }],
    requirements: input.requirements, category: input.category, createdAt: nowIso(),
  };
  await store.upsert("contracts", c);
  if (input.proposalId) {
    const p = await store.get<Proposal>("proposals", input.proposalId);
    if (p) await store.upsert("proposals", { ...p, stage: p.stage === "SUBMITTED" ? "INTERVIEW" : p.stage });
  }
  await requestApproval(store, { kind: "contract_acceptance", title: `Accept contract: ${c.title}`, summary: `${c.marketplace} · $${c.valueUsd} · client ${client.name} · AI assistance ${input.aiAssistanceAuthorized ? "authorized" : "NOT yet authorized"}`, requestedBy: "GROK-001", entityId: c.id });
  return c;
}

// ================================================================ production engine
async function setStage(store: PwStore, p: Project, stage: ProjectStage, note: string) {
  const next = { ...p, stage, timeline: [...p.timeline, { at: nowIso(), stage, note }] };
  await store.upsert("projects", next);
  return next;
}

export async function startProjectFromContract(store: PwStore, contractId: string, actor: string) {
  const c = await store.get<Contract>("contracts", contractId);
  if (!c) throw new Error("Contract not found");
  const opp = c.opportunityId ? await store.get<Opportunity>("opportunities", c.opportunityId) : null;
  const existing = (await store.list<Project>("projects")).find((p) => p.contractId === c.id);
  if (existing) return existing;
  const project: Project = {
    id: newId("prj_"), contractId: c.id, clientId: c.clientId, marketplace: c.marketplace, title: c.title, category: c.category ?? opp?.category ?? "research",
    requirements: c.requirements ?? opp?.clientRequirements ?? [], stage: "received", priceUsd: c.valueUsd, estCostUsd: 0, dueAt: c.dueAt, revisionCount: 0,
    portalToken: newId("pt_") + newId(), timeline: [{ at: nowIso(), stage: "received", note: `Step 1: confirmed contract ${c.id} received` }], createdAt: nowIso(),
  };
  await store.upsert("projects", project);
  if (opp) await store.upsert("opportunities", { ...opp, status: "converted" });
  await notify(store, { type: "order", title: `Client order received: ${c.title}`, body: `$${c.valueUsd} via ${c.marketplace}`, href: `/workforce/projects?id=${project.id}` });
  await audit(store, actor, "project.created", "projects", project.id);
  return advanceProject(store, project.id, actor);
}

export async function startProjectFromOrder(store: PwStore, orderId: string) {
  const o = await store.get<Order>("orders", orderId);
  if (!o) throw new Error("Order not found");
  if (o.status !== "paid") throw new Error("Only paid orders enter production");
  if (o.projectId) return store.get<Project>("projects", o.projectId);
  const t = templateById(o.serviceTemplateId);
  const client: Client = { id: newId("cli_"), name: o.customerName, email: o.customerEmail, marketplace: "pixelspun", aiAssistanceAuthorized: o.aiAssistanceConsent, confidential: false, createdAt: nowIso() };
  await store.upsert("clients", client);
  const project: Project = {
    id: newId("prj_"), orderId: o.id, clientId: client.id, marketplace: "pixelspun", title: `${t?.name ?? "Custom project"} — ${o.customerName}`, category: t?.category ?? "research", serviceTemplateId: o.serviceTemplateId,
    requirements: o.requirements.split(/\n|(?<=\.)\s+/).map((x) => x.trim()).filter((x) => x.length > 3).slice(0, 12), stage: "received", priceUsd: o.quoteUsd, estCostUsd: 0,
    dueAt: new Date(Date.now() + (t?.deliveryDays ?? 7) * 86_400_000).toISOString(), revisionCount: 0, portalToken: o.portalToken,
    timeline: [{ at: nowIso(), stage: "received", note: "Step 1: paid storefront order received" }], createdAt: nowIso(),
  };
  await store.upsert("projects", project);
  await store.upsert("orders", { ...o, status: "in_production", projectId: project.id });
  await notify(store, { type: "order", title: "Client order received", body: project.title, href: `/workforce/projects?id=${project.id}` });
  return advanceProject(store, project.id, SYSTEM);
}

/** Steps 2–7: requirements → authorization → estimate → plan → subtasks → assignment → enqueue. Idempotent. */
export async function advanceProject(store: PwStore, projectId: string, actor: string) {
  let p = await store.get<Project>("projects", projectId);
  if (!p) throw new Error("Project not found");
  if (["in_production", "quality_review", "compiling", "documentation", "delivery_approval", "delivered", "paid", "cancelled"].includes(p.stage)) return p;
  // Step 2: requirements
  if (!p.requirements.length) {
    p = await setStage(store, p, "blocked", "Step 2: no requirements captured — Client Success must collect them");
    p.blockedReason = "Missing requirements";
    await store.upsert("projects", p);
    return p;
  }
  p = await setStage(store, p, "requirements", `Step 2: ${p.requirements.length} requirements extracted by GROK-008`);
  // Step 3: authorization for AI-assisted fulfillment
  const client = await store.get<Client>("clients", p.clientId);
  if (!client?.aiAssistanceAuthorized) {
    p = await setStage(store, p, "authorization", "Step 3: awaiting client authorization for AI-assisted fulfillment");
    await requestApproval(store, { kind: "client_authorization", title: `Confirm client authorization: ${p.title}`, summary: "Confirm the client has agreed to AI-assisted fulfillment with human review before work begins.", requestedBy: "GROK-003", entityId: p.id });
    return p;
  }
  p = await setStage(store, p, "authorization", "Step 3: client authorization for AI-assisted fulfillment verified");
  // Step 4: estimate
  const tpl = p.serviceTemplateId ? templateById(p.serviceTemplateId) : undefined;
  const blueprint = tpl?.blueprint ?? blueprintFor(p.category);
  const s = await getSettings(store);
  const fee = marketplaceFee(p.marketplace, p.priceUsd, s.fees);
  p = { ...p, estCostUsd: estimateProjectCost(blueprint) };
  p = await setStage(store, p, "estimating", `Step 4: est. API cost $${p.estCostUsd}, marketplace/processing fee $${fee} (estimates)`);
  // Steps 5–7: plan, subtasks, assignment
  const existing = (await store.list<Task>("tasks")).filter((t) => t.projectId === p!.id);
  if (!existing.length) {
    const agents = await getAgents(store);
    const depts = await getDepartments(store);
    const open = (await store.list<Task>("tasks")).filter((t) => ["pending", "queued", "running"].includes(t.status));
    const created: Task[] = [];
    for (const [i, b] of blueprint.entries()) {
      const pick = chooseAgent(b.kind, agents, [...open, ...created], depts);
      const t: Task = {
        id: newId("tsk_"), projectId: p.id, kind: b.kind, title: b.title, instructions: `${b.title} for "${p.title}". Address every client requirement.`, agentId: pick.agentId,
        status: pick.agentId ? "pending" : "blocked", attempts: 0, maxAttempts: s.maxRevisions + 1, weight: b.weight, costUsd: 0, tokens: 0, error: pick.agentId ? undefined : pick.reason, createdAt: nowIso(),
      };
      created.push(t);
      await store.upsert("tasks", t);
      if (pick.agentId) await store.upsert("task_assignments", { id: newId("asg_"), taskId: t.id, agentId: pick.agentId, reason: pick.reason, at: nowIso() });
      for (const d of b.dependsOn ?? []) await store.upsert("task_dependencies", { id: newId("dep_"), taskId: t.id, dependsOn: created[d]?.id ?? "" });
      void i;
    }
    p = await setStage(store, p, "planning", `Steps 5–7: plan with ${created.length} subtasks; assigned by GROK-001`);
    if (created.some((t) => t.status === "blocked")) await notify(store, { type: "error", title: "Capacity gap", body: created.find((t) => t.status === "blocked")!.error!, href: "/workforce/agents" });
  }
  p = await setStage(store, p, "in_production", "Step 8: subtasks queued for execution");
  await enqueueRunnable(store, p.id);
  await audit(store, actor, "project.advanced", "projects", p.id, p.stage);
  return p;
}

async function deps(store: PwStore, taskId: string) {
  return (await store.list<{ taskId: string; dependsOn: string }>("task_dependencies")).filter((d) => d.taskId === taskId).map((d) => d.dependsOn);
}
async function enqueueTask(store: PwStore, t: Task, salt = "") {
  await store.upsert("tasks", { ...t, status: "queued" });
  await enqueue(store, "execute_task", { taskId: t.id }, `task:${t.id}:${t.attempts}${salt ? `:${salt}` : ""}`, { maxAttempts: 3 });
}
/** Queue every pending task whose dependencies are approved. */
export async function enqueueRunnable(store: PwStore, projectId: string) {
  const tasks = (await store.list<Task>("tasks")).filter((t) => t.projectId === projectId);
  for (const t of tasks.filter((t) => t.status === "pending")) {
    const d = await deps(store, t.id);
    if (d.every((id) => tasks.find((x) => x.id === id)?.status === "approved")) await enqueueTask(store, t);
  }
}

// ================================================================ execution
const useSimulation = (store: PwStore) => store.env === "demo" && !(grokConfigured() && process.env.PW_DEMO_USE_GROK === "1");

/** Generate text for an agent, enforcing token budget, spend caps, timeout. Records API usage. */
async function generate(store: PwStore, agent: Agent, title: string, kind: Task["kind"], requirements: string[], user: string, taskId: string | undefined): Promise<GrokResult> {
  if (useSimulation(store)) {
    const r = simulatedDraft(agent.name, title, kind, requirements);
    await store.upsert("api_usage", { id: newId("api_"), agentId: agent.id, taskId, provider: "xai", model: "simulated", inputTokens: 0, outputTokens: 0, costUsd: 0, simulated: true, at: nowIso() } satisfies ApiUsage);
    return r;
  }
  if (!grokConfigured()) throw Object.assign(new Error("XAI_API_KEY is not configured — live execution unavailable"), { retryable: false });
  const s = await getSettings(store);
  const cfg = { ...grokConfig(), timeoutMs: agent.budget.timeoutSec * 1000 };
  const usage = await store.list<ApiUsage>("api_usage");
  const today = dayKey();
  const spentToday = usage.filter((u) => !u.simulated && u.at.startsWith(today)).reduce((a, u) => a + u.costUsd, 0);
  const tokensToday = usage.filter((u) => u.agentId === agent.id && u.at.startsWith(today)).reduce((a, u) => a + u.inputTokens + u.outputTokens, 0);
  const maxOut = 2500;
  if (tokensToday + Math.ceil((agent.systemPrompt.length + user.length) / 4) + maxOut > agent.budget.dailyTokenBudget)
    throw Object.assign(new Error(`Agent daily token budget (${agent.budget.dailyTokenBudget}) reached`), { retryable: false });
  const projected = projectCost(cfg, agent.systemPrompt.length + user.length, maxOut);
  const spend = checkSpend({ spentTodayUsd: spentToday, projectedUsd: projected, capUsd: dailyCap(s, today), agentTaskLimitUsd: agent.budget.costLimitUsd });
  if (!spend.ok) {
    if (spend.overCap) {
      await requestApproval(store, { kind: "api_overage", title: `Raise today's API cap (${today})`, summary: `${spend.reason}. Approve +$5 for today to resume blocked tasks.`, payload: { day: today, amountUsd: 5 }, requestedBy: "GROK-002", entityId: `cap:${today}` });
      await notify(store, { type: "budget", title: "API budget cap reached", body: spend.reason!, href: "/workforce/approvals" });
    }
    throw Object.assign(new Error(spend.reason!), { retryable: false, blocked: true });
  }
  const r = await grokChat({ system: agent.systemPrompt, user, maxOutputTokens: maxOut }, cfg);
  await store.upsert("api_usage", { id: newId("api_"), agentId: agent.id, taskId, provider: "xai", model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: r.costUsd, simulated: false, at: nowIso() } satisfies ApiUsage);
  if (r.costUsd > agent.budget.costLimitUsd && taskId) await awardXp(store, agent.id, "budget_overrun", taskId);
  return r;
}

async function log(store: PwStore, t: Task, level: "info" | "warn" | "error", message: string) {
  await store.upsert("task_execution_logs", { id: newId("log_"), taskId: t.id, agentId: t.agentId ?? "", attempt: t.attempts, level, message, at: nowIso() });
}

/** Execute one task: steps 8–11 for that task. Safe to call twice — an approved task is never re-executed. */
export async function executeTask(store: PwStore, taskId: string) {
  const t0 = await store.get<Task>("tasks", taskId);
  if (!t0) throw new Error("Task not found");
  if (["approved", "cancelled", "awaiting_qa"].includes(t0.status)) return t0; // idempotency: duplicate execution prevented
  const p = await store.get<Project>("projects", t0.projectId);
  if (!p) throw new Error("Project not found");
  const s = await getSettings(store);
  const agents = await getAgents(store);
  const depts = await getDepartments(store);
  const agent = agents.find((a) => a.id === t0.agentId);
  if (!agent) throw Object.assign(new Error("Task has no assigned agent"), { retryable: false });
  const run = isAgentRunnable(agent, depts, s);
  if (!run.ok) throw Object.assign(new Error(run.reason), { retryable: true, paused: true });
  if (!canExecuteInternal(t0.kind, s.mode)) throw Object.assign(new Error(`${s.mode} mode does not execute ${t0.kind} tasks`), { retryable: true, paused: true });

  let t: Task = { ...t0, status: "running", attempts: t0.attempts + 1, startedAt: nowIso(), error: undefined };
  await store.upsert("tasks", t);
  const sim = useSimulation(store);
  await emit(store, { agentId: agent.id, type: "task_started", state: stateForKind(t.kind), taskId: t.id, projectId: p.id, message: `${t.title} (attempt ${t.attempts})`, simulated: sim });
  await log(store, t, "info", `Attempt ${t.attempts} started by ${agent.id}`);

  // Isolation: the agent sees only this project's requirements and approved outputs of its own dependencies.
  const depIds = await deps(store, t.id);
  const allTasks = await store.list<Task>("tasks");
  const depOutputs = allTasks.filter((x) => depIds.includes(x.id) && x.status === "approved");
  for (const d of depOutputs) if (d.agentId && d.agentId !== agent.id) await emit(store, { agentId: agent.id, type: "collaborating", state: "collaborating", taskId: t.id, projectId: p.id, message: `Using ${d.agentId}'s "${d.title}"`, simulated: sim });
  const reviews = (await store.list<QualityReview>("quality_reviews")).filter((r) => r.taskId === t.id && !r.passed).sort((a, b) => b.at.localeCompare(a.at));
  const memories = (await store.list<{ agentId: string; content: string; kind: string }>("agent_memories")).filter((m) => m.agentId === agent.id && m.kind === "lesson").slice(-5);
  const user = [
    `Task: ${t.title}\nType: ${t.kind}\n${t.instructions}`,
    memories.length ? `Lessons from your past QA feedback:\n- ${memories.map((m) => m.content).join("\n- ")}` : "",
    reviews[0] ? `REVISION REQUEST — previous attempt failed QA: ${reviews[0].notes}` : "",
    depOutputs.length ? `Approved inputs from teammates:\n${depOutputs.map((d) => `### ${d.title}\n${(d.output ?? "").slice(0, 4000)}`).join("\n\n")}` : "",
    wrapUntrusted("client_requirements", p.requirements.map((r) => `- ${r}`).join("\n")),
  ].filter(Boolean).join("\n\n");

  let r: GrokResult;
  try {
    r = await generate(store, agent, t.title, t.kind, p.requirements, user, t.id);
  } catch (e) {
    const err = e as Error & { retryable?: boolean; blocked?: boolean };
    // "queued" (not "pending") while the job retries, so enqueueRunnable can never queue a second copy.
    t = { ...t, status: err.blocked ? "blocked" : t.attempts >= t.maxAttempts || err.retryable === false ? "failed" : "queued", error: err.message, finishedAt: nowIso() };
    await store.upsert("tasks", t);
    await log(store, t, "error", err.message);
    await emit(store, { agentId: agent.id, type: "task_failed", state: "error", taskId: t.id, projectId: p.id, message: err.message, simulated: sim });
    if (t.status === "failed") await notify(store, { type: "error", title: `Task failed: ${t.title}`, body: err.message, href: `/workforce/projects?id=${p.id}` });
    throw Object.assign(err, { handled: true, retryable: t.status === "queued" });
  }

  // Step 9: store intermediate deliverable
  const prior = (await store.list<Deliverable>("deliverables")).filter((d) => d.projectId === p.id);
  const hash = contentHash(r.text);
  const deliverable: Deliverable = { id: newId("dlv_"), projectId: p.id, taskId: t.id, kind: "intermediate", title: t.title, content: r.text, contentHash: hash, simulated: r.simulated, version: prior.filter((d) => d.taskId === t.id).length + 1, createdAt: nowIso() };
  await store.upsert("deliverables", deliverable);
  t = { ...t, status: "awaiting_qa", output: r.text, outputSimulated: r.simulated, costUsd: t.costUsd + r.costUsd, tokens: t.tokens + r.inputTokens + r.outputTokens };
  await store.upsert("tasks", t);
  await emit(store, { agentId: agent.id, type: "task_progress", state: stateForKind(t.kind), taskId: t.id, projectId: p.id, message: "Deliverable stored; sent to QA", simulated: r.simulated });

  // Step 10: automated checks + QA agent review
  return reviewTask(store, t, p, prior.filter((d) => d.taskId !== t.id).map((d) => d.contentHash));
}

async function reviewTask(store: PwStore, t: Task, p: Project, otherHashes: string[]) {
  const agents = await getAgents(store);
  const s = await getSettings(store);
  const qa = agents.find((a) => a.id === "GROK-019" && a.enabled && !a.paused) ?? agents.find((a) => a.skills.includes("qa") && a.enabled && !a.paused);
  const checks = automatedChecks(t, t.output ?? "", p.requirements, otherHashes);
  let reviewerScore: number | undefined;
  let notes = checks.filter((c) => !c.passed).map((c) => `${c.check}: ${c.detail}`).join("; ");
  if (qa) await emit(store, { agentId: qa.id, type: "task_started", state: "quality_review", taskId: t.id, projectId: p.id, message: `Reviewing "${t.title}"`, simulated: store.env === "demo" });
  if (qa && !useSimulation(store)) {
    try {
      const r = await generate(store, qa, `QA: ${t.title}`, "qa", p.requirements, `Review this deliverable against every requirement. Reply ONLY with JSON {"score":0-100,"passed":boolean,"notes":"…"}.\n${wrapUntrusted("client_requirements", p.requirements.join("\n"))}\n${wrapUntrusted("deliverable", t.output ?? "")}`, t.id);
      const m = r.text.match(/\{[\s\S]*\}/);
      const j = m ? (JSON.parse(m[0]) as { score?: number; notes?: string }) : {};
      reviewerScore = Math.max(0, Math.min(100, Number(j.score ?? 0)));
      notes = [notes, j.notes].filter(Boolean).join(" · ");
    } catch (e) {
      notes = [notes, `QA agent review unavailable: ${e instanceof Error ? e.message : e}`].filter(Boolean).join(" · ");
    }
  }
  const score = qaScore(checks, reviewerScore);
  const critical = checks.filter((c) => /Non-empty|fabricated|duplicate/i.test(c.check) && !c.passed);
  const passed = critical.length === 0 && score >= 70 && (reviewerScore === undefined || reviewerScore >= 70);
  const review: QualityReview = { id: newId("qa_"), projectId: p.id, taskId: t.id, reviewerAgentId: qa?.id ?? "automated", automated: checks, score, passed, notes: notes || "All checks passed", at: nowIso() };
  await store.upsert("quality_reviews", review);
  const sim = !!t.outputSimulated;

  if (passed) {
    const done: Task = { ...t, status: "approved", finishedAt: nowIso() };
    await store.upsert("tasks", done);
    await emit(store, { agentId: t.agentId!, type: "task_completed", state: "completed", taskId: t.id, projectId: p.id, message: `QA passed (${score})`, simulated: sim });
    await awardXp(store, t.agentId!, "qa_passed", t.id);
    await notify(store, { type: "task", title: `Task approved by QA: ${t.title}`, body: `Score ${score}${sim ? " · SIMULATED" : ""}`, href: `/workforce/projects?id=${p.id}` });
    await enqueueRunnable(store, p.id);
    await maybeCompile(store, p.id);
    return done;
  }
  // Step 11: revisions
  if (checks.find((c) => c.check.startsWith("Not a duplicate") && !c.passed)) await awardXp(store, t.agentId!, "duplicate_deliverable", `${t.id}:${t.attempts}`);
  await awardXp(store, t.agentId!, "quality_failure", `${t.id}:${t.attempts}`);
  await store.upsert("agent_memories", { id: newId("mem_"), agentId: t.agentId!, kind: "lesson", content: `QA (${t.kind}): ${notes.slice(0, 300)}`, sourceTaskId: t.id, at: nowIso() });
  await store.upsert("agent_training", { id: newId("trn_"), agentId: t.agentId!, kind: "improvement", title: `Improve ${t.kind} deliverables`, detail: `QA failed "${t.title}" (score ${score}): ${notes}`, status: "proposed", sourceTaskId: t.id, at: nowIso() } satisfies AgentTraining);
  await notify(store, { type: "qa_failure", title: `QA failed: ${t.title}`, body: notes.slice(0, 200), href: "/workforce/quality" });
  if (t.attempts < t.maxAttempts && s.maxRevisions > 0) {
    const again: Task = { ...t, status: "pending", error: `Revision requested: ${notes.slice(0, 200)}` };
    await store.upsert("tasks", again);
    const pr = await store.get<Project>("projects", p.id);
    if (pr) await setStage(store, { ...pr, revisionCount: pr.revisionCount + 1 }, "revision", `Step 11: revision requested for "${t.title}"`);
    const pr2 = await store.get<Project>("projects", p.id);
    if (pr2) await setStage(store, pr2, "in_production", "Revision queued");
    await enqueueTask(store, again);
    return again;
  }
  const rejected: Task = { ...t, status: "rejected", finishedAt: nowIso() };
  await store.upsert("tasks", rejected);
  await emit(store, { agentId: t.agentId!, type: "task_failed", state: "error", taskId: t.id, projectId: p.id, message: "Rejected after maximum revisions", simulated: sim });
  const pr = await store.get<Project>("projects", p.id);
  if (pr) await setStage(store, { ...pr, blockedReason: `"${t.title}" rejected after ${t.attempts} attempts` }, "blocked", "Escalated to CEO by GROK-001");
  return rejected;
}

async function requeueProjectForRevision(store: PwStore, p: Project, note: string) {
  const tasks = (await store.list<Task>("tasks")).filter((t) => t.projectId === p.id && t.status === "approved" && t.kind !== "delivery");
  const last = tasks.sort((a, b) => b.weight - a.weight)[0];
  if (!last) return;
  const again: Task = { ...last, status: "pending", maxAttempts: last.attempts + 1, instructions: `${last.instructions}\nOperator revision note: ${note}` };
  await store.upsert("tasks", again);
  await enqueueTask(store, again, `rev:${p.revisionCount}`);
}

/** Steps 12–14: once every production task is approved, compile, document and request delivery approval. */
async function maybeCompile(store: PwStore, projectId: string) {
  const p = await store.get<Project>("projects", projectId);
  if (!p || !["in_production", "revision", "quality_review"].includes(p.stage)) return;
  const tasks = (await store.list<Task>("tasks")).filter((t) => t.projectId === projectId);
  if (!tasks.length || !tasks.every((t) => t.status === "approved")) return;
  const finals = (await store.list<Deliverable>("deliverables")).filter((d) => d.projectId === projectId && d.kind !== "intermediate");
  const simulated = tasks.some((t) => t.outputSimulated);
  let cur = await setStage(store, p, "compiling", "Step 12: final deliverable compiled");
  const compiled = tasks.map((t) => `# ${t.title}\n\n${t.output ?? ""}`).join("\n\n---\n\n");
  await store.upsert("deliverables", { id: newId("dlv_"), projectId, kind: "final", title: `${p.title} — final deliverable`, content: compiled, contentHash: contentHash(compiled), simulated, version: finals.filter((d) => d.kind === "final").length + 1, createdAt: nowIso() } satisfies Deliverable);
  const doc = `# Delivery notes — ${p.title}\n\n## Requirements covered\n${p.requirements.map((r) => `- ${r}`).join("\n")}\n\n## Contents\n${tasks.map((t) => `- ${t.title} (${t.kind}, by ${t.agentId})`).join("\n")}\n\n## How this was produced\nAI-assisted production by the PixelSpun workforce with automated QA and human approval before delivery.${simulated ? "\n\n> SIMULATED — demonstration environment." : ""}`;
  await store.upsert("deliverables", { id: newId("dlv_"), projectId, kind: "documentation", title: "Client documentation", content: doc, contentHash: contentHash(doc), simulated, version: 1, createdAt: nowIso() } satisfies Deliverable);
  cur = await setStage(store, cur, "documentation", "Step 13: client documentation generated by GROK-020");
  cur = await setStage(store, cur, "delivery_approval", "Step 14: delivery approval requested");
  await requestApproval(store, { kind: "final_delivery", title: `Approve final delivery: ${p.title}`, summary: `${tasks.length} approved subtasks · price $${p.priceUsd}${simulated ? " · SIMULATED demo output" : ""}`, requestedBy: "GROK-020", entityId: p.id });
}

// ================================================================ payments & reconciliation (step 15–16)
export async function recordPayment(store: PwStore, input: { projectId?: string; orderId?: string; contractId?: string; marketplace: Payment["marketplace"]; grossUsd: number; reference: string; verifiedBy: Payment["verifiedBy"]; marketplaceFeeUsd?: number; processingFeeUsd?: number; payoutConfirmed?: boolean }, actor: string) {
  if (!input.reference.trim()) throw new Error("A payment reference (Stripe/marketplace transaction id) is required for verification");
  const dup = (await store.list<Payment>("payments")).find((x) => x.reference === input.reference);
  if (dup) return dup; // idempotent: webhooks and manual entries never double-count
  const s = await getSettings(store);
  const fee = input.marketplaceFeeUsd ?? (input.marketplace === "pixelspun" ? 0 : marketplaceFee(input.marketplace, input.grossUsd, s.fees));
  const proc = input.processingFeeUsd ?? (input.marketplace === "pixelspun" ? marketplaceFee("pixelspun", input.grossUsd, s.fees) : 0);
  const pay: Payment = { id: newId("pay_"), marketplace: input.marketplace, projectId: input.projectId, orderId: input.orderId, contractId: input.contractId, grossUsd: input.grossUsd, marketplaceFeeUsd: fee, processingFeeUsd: proc, status: "confirmed", reference: input.reference, verifiedBy: input.verifiedBy, payoutConfirmed: input.payoutConfirmed ?? input.verifiedBy === "stripe_webhook", at: nowIso() };
  await store.upsert("payments", pay);
  await store.append("revenue_transactions", { id: newId("rtx_"), type: "collected", amountUsd: pay.grossUsd, paymentId: pay.id, projectId: pay.projectId, at: pay.at });
  if (fee) await store.append("revenue_transactions", { id: newId("rtx_"), type: "marketplace_fee", amountUsd: fee, paymentId: pay.id, projectId: pay.projectId, at: pay.at });
  if (proc) await store.append("revenue_transactions", { id: newId("rtx_"), type: "processing_fee", amountUsd: proc, paymentId: pay.id, projectId: pay.projectId, at: pay.at });
  await audit(store, actor, "payment.confirmed", "payments", pay.id, `${pay.marketplace} $${pay.grossUsd} ref ${pay.reference} via ${pay.verifiedBy}`);
  await notify(store, { type: "payment", title: `Payment confirmed: $${pay.grossUsd.toFixed(2)}`, body: `${pay.marketplace} · ${pay.reference}`, href: "/workforce/revenue" });
  if (pay.projectId) await reconcileProject(store, pay.projectId);
  await refreshProgress(store);
  return pay;
}

export async function recordRefund(store: PwStore, paymentId: string, amountUsd: number, reason: string, actor: string) {
  const pay = await store.get<Payment>("payments", paymentId);
  if (!pay) throw new Error("Payment not found");
  const r: Refund = { id: newId("rfd_"), paymentId, amountUsd, reason, at: nowIso() };
  await store.upsert("refunds", r);
  await store.append("revenue_transactions", { id: newId("rtx_"), type: "refund", amountUsd, paymentId, projectId: pay.projectId, at: r.at });
  await audit(store, actor, "payment.refund", "refunds", r.id, `$${amountUsd}: ${reason}`);
  return r;
}

async function reconcileProject(store: PwStore, projectId: string) {
  const p = await store.get<Project>("projects", projectId);
  if (!p) return;
  const pays = (await store.list<Payment>("payments")).filter((x) => x.projectId === projectId && isCollected(x));
  const collected = pays.reduce((a, x) => a + x.grossUsd, 0);
  if (p.stage !== "delivered" || collected + 0.005 < p.priceUsd) return;
  const paid = await setStage(store, p, "paid", `Step 15: payment reconciled ($${collected.toFixed(2)})`);
  const tasks = (await store.list<Task>("tasks")).filter((t) => t.projectId === projectId);
  const contributors = [...new Set(tasks.filter((t) => t.status === "approved" && t.agentId).map((t) => t.agentId!))];
  const net = collected - pays.reduce((a, x) => a + x.marketplaceFeeUsd + x.processingFeeUsd, 0) - tasks.reduce((a, t) => a + t.costUsd, 0);
  // Step 16: XP for verified events, once each.
  for (const id of contributors) {
    await awardXp(store, id, "client_acceptance", projectId);
    if (p.dueAt && p.deliveredAt && p.deliveredAt <= p.dueAt) await awardXp(store, id, "on_time_delivery", projectId);
    if (p.dueAt && p.deliveredAt && p.deliveredAt > p.dueAt) await awardXp(store, id, "deadline_failure", projectId);
    if (net > 0) await awardXp(store, id, "profitable_project", projectId);
  }
  await setStage(store, paid, "paid", `Step 16: XP awarded to ${contributors.length} agents; net $${net.toFixed(2)}`);
  if (p.contractId) {
    const c = await store.get<Contract>("contracts", p.contractId);
    if (c) await store.upsert("contracts", { ...c, status: "completed", milestones: c.milestones.map((m) => ({ ...m, status: "paid" as const })) });
    const prop = c?.proposalId ? await store.get<Proposal>("proposals", c.proposalId) : null;
    if (prop) await store.upsert("proposals", { ...prop, stage: "PAYMENT_CONFIRMED" });
  }
}

/** Verified five-star review: requires evidence (link to the review on the marketplace). */
export async function recordReview(store: PwStore, projectId: string, rating: number, evidenceUrl: string, actor: string) {
  if (!/^https:\/\//.test(evidenceUrl)) throw new Error("A link to the published review is required as evidence");
  await audit(store, actor, "review.verified", "projects", projectId, `${rating}★ ${evidenceUrl}`);
  if (rating >= 5) {
    const tasks = (await store.list<Task>("tasks")).filter((t) => t.projectId === projectId && t.status === "approved" && t.agentId);
    for (const id of new Set(tasks.map((t) => t.agentId!))) await awardXp(store, id, "five_star_review", projectId);
  }
}

// ================================================================ XP, promotions, achievements, HQ
export async function awardXp(store: PwStore, agentId: string, reason: XpReason, entityId: string) {
  const ledger = await store.list<XpTransaction>("agent_experience_transactions");
  const tx = xpAward(ledger, agentId, reason, entityId, nowIso(), newId("xp_"));
  if (!tx) return null;
  if (!(await store.append("agent_experience_transactions", tx))) return null;
  const ag = await store.get<Agent>("agents", agentId);
  if (ag) await store.upsert("agents", { ...ag, xp: ag.xp + tx.amount });
  return tx;
}

export async function refreshProgress(store: PwStore) {
  const [agents, tasks, reviews, ledger, held, payments, refunds, contracts, projects, upgrades, audits] = await Promise.all([
    getAgents(store), store.list<Task>("tasks"), store.list<QualityReview>("quality_reviews"), store.list<XpTransaction>("agent_experience_transactions"),
    store.list<AgentAchievement>("agent_achievements"), store.list<Payment>("payments"), store.list<Refund>("refunds"), store.list<Contract>("contracts"),
    store.list<Project>("projects"), store.list<HeadquartersUpgrade>("headquarters_upgrades"), store.list<{ action: string; entityId?: string }>("audit_logs"),
  ]);
  const resolved = new Set(audits.filter((a) => a.action === "compliance.resolve").map((a) => a.entityId));
  // Promotions
  for (const a of agents) {
    const mine = tasks.filter((t) => t.agentId === a.id);
    const approved = mine.filter((t) => t.status === "approved").length;
    const q = qualityScore(reviews.filter((r) => mine.some((t) => t.id === r.taskId)).map((r) => r.score)) ?? 0;
    const violations = ledger.filter((x) => x.agentId === a.id && x.reason === "compliance_violation" && !resolved.has(x.id)).length;
    const lvl = eligibleLevel({ approvedTasks: approved, qualityScore: q, unresolvedCriticalViolations: violations, currentLevel: a.level });
    if (lvl > a.level) {
      const info = levelInfo(lvl);
      await store.upsert("agents", { ...a, level: lvl });
      await store.upsert("agent_promotions", { id: newId("prm_"), agentId: a.id, fromLevel: a.level, toLevel: lvl, rank: info.rank, at: nowIso(), seen: false } satisfies AgentPromotion);
      await store.upsert("agent_workstations", { id: `ws_${a.id}`, agentId: a.id, tier: info.workstation, upgradedAt: nowIso() });
      await emit(store, { agentId: a.id, type: "promoted", state: "completed", message: `Promoted to ${info.rank} — ${info.workstation} unlocked`, simulated: store.env === "demo" });
      await notify(store, { type: "promotion", title: `${a.id} ${a.name} promoted to ${info.rank}`, body: `${info.workstation} unlocked`, href: `/workforce/agents/${a.id}` });
    }
  }
  // HQ upgrades from verified net collected revenue
  const net = payments.filter(isCollected).reduce((x, p) => x + p.grossUsd, 0) - refunds.reduce((x, r) => x + r.amountUsd, 0);
  const hq = hqLevelFor(net);
  const top = Math.max(1, ...upgrades.map((u) => u.level));
  for (let l = top + 1; l <= hq.level; l++) {
    const info = hqLevelFor([0, 0, 500, 2500, 10_000, 25_000, 100_000, 1_000_000][l]);
    await store.upsert("headquarters_upgrades", { id: newId("hqu_"), level: l, name: info.name, verifiedRevenueUsd: Math.round(net * 100) / 100, at: nowIso(), seen: false } satisfies HeadquartersUpgrade);
    await notify(store, { type: "hq_upgrade", title: `Headquarters upgraded: ${info.name}`, body: `Verified net revenue $${net.toFixed(2)}`, href: "/workforce/hq" });
    await notify(store, { type: "milestone", title: `Revenue milestone reached`, body: `$${info.milestoneUsd.toLocaleString()} verified`, href: "/workforce/revenue" });
  }
  // Achievements
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const perfect = projects.filter((p) => (p.stage === "paid" || p.stage === "delivered") && p.revisionCount === 0).flatMap((p) => {
    const pr = reviews.filter((r) => r.projectId === p.id);
    if (!pr.length || pr.some((r) => r.score < 95)) return [];
    return [...new Set(tasks.filter((t) => t.projectId === p.id && t.agentId).map((t) => t.agentId!))].map((agentId) => ({ agentId, projectId: p.id }));
  });
  const attributed = new Map<string, number>();
  for (const p of projects) {
    const pays = payments.filter((x) => x.projectId === p.id && isCollected(x));
    const netP = pays.reduce((a, x) => a + x.grossUsd - x.marketplaceFeeUsd - x.processingFeeUsd, 0);
    for (const [id, v] of Object.entries(attributeRevenue(netP, tasks.filter((t) => t.projectId === p.id)))) attributed.set(id, (attributed.get(id) ?? 0) + v);
  }
  const stats = agents.filter((a) => a.enabled).map((a) => {
    const mine = tasks.filter((t) => t.agentId === a.id);
    const byKind: Partial<Record<Task["kind"], number>> = {};
    for (const t of mine.filter((t) => t.status === "approved")) byKind[t.kind] = (byKind[t.kind] ?? 0) + 1;
    const rs = reviews.filter((r) => mine.some((t) => t.id === r.taskId));
    return {
      agentId: a.id, department: a.department, approvedByKind: byKind, approvedTotal: mine.filter((t) => t.status === "approved").length,
      qualityScore: qualityScore(rs.map((r) => r.score)) ?? 0, reviewedTasks: rs.length, firstPassStreak: firstPassStreak([...mine].sort((x, y) => (y.finishedAt ?? "").localeCompare(x.finishedAt ?? ""))),
      revenueUsd: attributed.get(a.id) ?? 0, monthXp: ledger.filter((x) => x.agentId === a.id && new Date(x.at) >= monthStart).reduce((s, x) => s + x.amount, 0),
    };
  });
  const earned = evaluateAchievements(held, { collectedUsd: net, contracts: contracts.filter((c) => c.status !== "pending_acceptance" && c.status !== "cancelled").length + payments.filter((p) => p.orderId && isCollected(p)).length, deliveredProjects: projects.filter((p) => p.stage === "delivered" || p.stage === "paid").length, perfectDeliveries: perfect }, stats);
  for (const e of earned) {
    await store.upsert("agent_achievements", { id: newId("ach_"), agentId: e.agentId, badge: e.badge, entityId: e.entityId, at: nowIso() } satisfies AgentAchievement);
    if (e.agentId) await emit(store, { agentId: e.agentId, type: "achievement", state: "completed", message: `Badge earned: ${e.badge}`, simulated: store.env === "demo" });
  }
}

// ================================================================ hiring & training
export async function requestAgentActivation(store: PwStore, agentId: string, projectedMonthlyUsd: number, slots: number) {
  const agents = await getAgents(store);
  const ag = agents.find((a) => a.id === agentId);
  if (!ag) throw new Error("Agent not found");
  if (ag.enabled) throw new Error("Agent already active");
  const active = agents.filter((a) => a.enabled).length;
  if (active >= slots) throw new Error(`All ${slots} agent slots are in use — unlock more through verified revenue milestones`);
  return requestApproval(store, { kind: "agent_activation", title: `Activate ${ag.id} ${ag.name} (${ag.title})`, summary: `Projected operating cost ≈ $${projectedMonthlyUsd}/month (estimate, at 35% utilization). Counts against the daily API cap.`, payload: { projectedMonthlyUsd }, requestedBy: "GROK-001", entityId: ag.id });
}

/** Supervised prompt testing: run the candidate prompt against the agent's recent tasks' requirements, score with automated QA. */
export async function testPromptRevision(store: PwStore, trainingId: string) {
  const tr = await store.get<AgentTraining>("agent_training", trainingId);
  if (!tr?.proposedPrompt) throw new Error("No proposed prompt to test");
  const v = validatePromptRevision(tr.proposedPrompt, GUARDRAILS_REF);
  if (!v.ok) {
    await store.upsert("agent_training", { ...tr, status: "rejected", detail: `${tr.detail}\nRejected: ${v.reason}` });
    throw new Error(v.reason);
  }
  const ag = await store.get<Agent>("agents", tr.agentId);
  if (!ag) throw new Error("Agent not found");
  const tasks = (await store.list<Task>("tasks")).filter((t) => t.agentId === ag.id).slice(-3);
  const projects = await store.list<Project>("projects");
  const scores: number[] = [];
  for (const t of tasks) {
    const p = projects.find((x) => x.id === t.projectId);
    if (!p) continue;
    const candidate = { ...ag, systemPrompt: tr.proposedPrompt };
    const r = await generate(store, candidate, `EVAL: ${t.title}`, t.kind, p.requirements, `${t.instructions}\n${wrapUntrusted("client_requirements", p.requirements.join("\n"))}`, undefined);
    scores.push(qaScore(automatedChecks(t, r.text, p.requirements)));
  }
  const evalScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  await store.upsert("agent_training", { ...tr, status: "testing", evalScore });
  await requestApproval(store, { kind: "prompt_deployment", title: `Deploy prompt v${ag.promptVersion + 1} for ${ag.id}`, summary: `Evaluation score ${evalScore} on ${scores.length} recent task(s)${useSimulation(store) ? " (simulated)" : ""}.`, requestedBy: "GROK-001", entityId: tr.id });
  return evalScore;
}

// ================================================================ job runner
export async function handleJob(store: PwStore, job: Job) {
  switch (job.type) {
    case "execute_task": return executeTask(store, job.payload.taskId);
    case "draft_proposal": return runDraftProposal(store, job.payload.opportunityId);
    case "advance_project": return advanceProject(store, job.payload.projectId, SYSTEM);
    default: throw new Error(`Unknown job type ${job.type}`);
  }
}

/** Drain up to `max` jobs. Used by the Railway worker, the cron route and the "Run queue" button. */
export async function runJobs(store: PwStore, max = 10, deadlineMs = 50_000) {
  const t0 = Date.now();
  const results: { id: string; type: string; ok: boolean; error?: string }[] = [];
  const s = await getSettings(store);
  if (s.globalPause) return { results, paused: true };
  while (results.length < max && Date.now() - t0 < deadlineMs) {
    const job = await store.claimJob(LEASE_SECONDS);
    if (!job) break;
    try {
      await handleJob(store, job);
      await completeJob(store, job);
      results.push({ id: job.id, type: job.type, ok: true });
    } catch (e) {
      const err = e as Error & { retryable?: boolean; paused?: boolean };
      if (err.paused) {
        // A pause defers work; it must not consume retry attempts or dead-letter the job.
        await store.upsert("jobs", { ...job, status: "queued", attempts: Math.max(0, job.attempts - 1), leaseUntil: undefined, lastError: err.message, runAfter: new Date(Date.now() + 60_000).toISOString() });
        results.push({ id: job.id, type: job.type, ok: false, error: err.message });
        continue;
      }
      const dead = await failJob(store, job, err.message, err.retryable !== false);
      if (dead && !err.paused) await notify(store, { type: "error", title: `Job failed permanently: ${job.type}`, body: err.message, href: "/workforce/settings#queue" });
      results.push({ id: job.id, type: job.type, ok: false, error: err.message });
    }
  }
  return { results, paused: false };
}

/** Draft free text with an agent (gig copy, packages, customer replies). Returns a DRAFT — nothing is sent. */
export async function draftText(store: PwStore, agentId: string, purpose: string, prompt: string, context: string[] = []) {
  const agents = await getAgents(store);
  const ag = agents.find((a) => a.id === agentId);
  if (!ag) throw new Error("Agent not found");
  const run = isAgentRunnable(ag, await getDepartments(store), await getSettings(store));
  if (!run.ok) throw new Error(run.reason);
  const r = await generate(store, ag, purpose, "copy", context, `${purpose}\n\n${wrapUntrusted("operator_brief", prompt)}`, undefined);
  await audit(store, agentId, "draft.generated", "drafts", undefined, purpose);
  return { text: r.text, simulated: r.simulated, costUsd: r.costUsd };
}
