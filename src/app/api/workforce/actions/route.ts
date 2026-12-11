// Single typed command endpoint for the workforce console. Every action declares the permission it needs.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { actor, jsonError, requirePerm } from "@/lib/pw/api";
import { encryptSecret, encryptionConfigured } from "@/lib/pw/crypto";
import { seedDemo } from "@/lib/pw/demo";
import * as E from "@/lib/pw/engine";
import { grokConfigured } from "@/lib/pw/grok";
import { integrationStatuses, testIntegration } from "@/lib/pw/integrations";
import { audit, currentStore, emit, ENV_COOKIE, getAgents, getSettings, saveSettings } from "@/lib/pw/ops";
import { liveReadiness, protectedFieldChanges, validatePromptRevision, type Permission } from "@/lib/pw/policy";
import { agentSlots, projectedMonthlyCost } from "@/lib/pw/progression";
import { GUARDRAILS, TOOL_REGISTRY, buildSystemPrompt, deptById } from "@/lib/pw/roster";
import { newId, nowIso, storeFor, supabaseConfigured, type PwStore } from "@/lib/pw/store";
import { revenueClasses } from "@/lib/pw/finance";
import { financeInput, loadWorkspace } from "@/lib/pw/views";
import type { Agent, AgentPromotion, Approval, Department, HeadquartersUpgrade, IntegrationRecord, Notification, Opportunity, Proposal, SystemSettings } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const id = z.string().min(1).max(100);
const money = z.number().finite().min(0).max(10_000_000);
const cats = z.enum(["website_development", "graphic_design", "ai_automation", "social_media", "video_production", "seo", "data_entry", "research", "copywriting", "ecommerce", "business_intelligence"]);
const mkt = z.enum(["fiverr", "upwork", "pixelspun", "direct"]);

type Handler = { perm: Permission; schema: z.ZodType; run: (store: PwStore, input: never, who: { id: string }) => Promise<unknown> };
const H = <S extends z.ZodType>(perm: Permission, schema: S, run: (store: PwStore, input: z.infer<S>, who: { id: string }) => Promise<unknown>): Handler => ({ perm, schema, run: run as Handler["run"] });

async function liveCheck() {
  const live = storeFor("live");
  const s = await getSettings(live);
  const integ = await live.get<IntegrationRecord>("integrations", "xai");
  const approved = (await live.list<Approval>("approvals")).some((a) => a.kind === "enable_live" && a.status === "approved");
  return liveReadiness({
    grokConfigured: grokConfigured(), grokTested: !!integ?.lastTest?.ok, dbDurable: supabaseConfigured(), authConfigured: !!(process.env.APP_PASSWORD && process.env.AUTH_SECRET),
    encryptionKey: encryptionConfigured(), spendCapUsd: s.dailyApiCapUsd, mode: s.mode, operatorApproved: approved,
    marketplaceIntegrations: integrationStatuses().filter((i) => i.id === "fiverr" || i.id === "upwork").map((i) => ({ id: i.id, mode: i.mode === "manual" ? "manual" : "official_api" })),
  });
}

const ACTIONS: Record<string, Handler> = {
  switch_env: H("view", z.object({ env: z.enum(["demo", "live"]) }), async (_s, i) => {
    if (i.env === "live" && !(await getSettings(storeFor("live"))).liveEnabled) throw new Error("Live workforce is not enabled — use ENABLE LIVE WORKFORCE");
    (await cookies()).set(ENV_COOKIE, i.env, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
    return { env: i.env };
  }),
  seed_demo: H("operate", z.object({}), async (s) => {
    if (s.env !== "demo") throw new Error("Demo data can only be loaded in the demonstration environment");
    return seedDemo();
  }),
  import_opportunity: H("operate", z.object({ marketplace: mkt, title: z.string().min(3).max(200), category: cats, budgetUsd: money, estHours: z.number().min(0.5).max(2000), description: z.string().max(10_000), clientRequirements: z.array(z.string().max(300)).max(30), listingUrl: z.string().max(500).default(""), skills: z.array(z.string()).default([]), clientSignals: z.object({ paymentVerified: z.boolean().optional(), rating: z.number().min(0).max(5).optional(), hires: z.number().min(0).optional(), spentUsd: z.number().optional() }).default({}) }), async (s, i) =>
    E.ingestOpportunity(s, { ...i, source: "manual_import" })),
  opportunity_update: H("operate", z.object({ id, saved: z.boolean().optional(), status: z.enum(["new", "qualified", "dismissed"]).optional() }), async (s, i) => {
    const o = await s.get<Opportunity>("opportunities", i.id);
    if (!o) throw new Error("Not found");
    return s.upsert("opportunities", { ...o, ...(i.saved !== undefined && { saved: i.saved }), ...(i.status && { status: i.status }) });
  }),
  compliance_override: H("approve", z.object({ id, status: z.enum(["cleared", "blocked"]), note: z.string().min(5).max(500) }), async (s, i, who) => {
    const o = await s.get<Opportunity>("opportunities", i.id);
    if (!o) throw new Error("Not found");
    if (o.complianceStatus === "blocked" && i.status === "cleared") throw new Error("Blocked opportunities violate marketplace rules and cannot be cleared");
    await audit(s, who.id, `compliance.human_${i.status}`, "opportunities", o.id, i.note);
    return s.upsert("opportunities", { ...o, complianceStatus: i.status, complianceNotes: [...o.complianceNotes, `Human review: ${i.note}`] });
  }),
  draft_proposal: H("operate", z.object({ id }), async (s, i) => {
    const r = await E.draftProposal(s, i.id);
    await E.runJobs(s, 3, 25_000);
    return r;
  }),
  proposal_submitted: H("operate", z.object({ id }), async (s, i, who) => E.markProposalSubmitted(s, i.id, who.id)),
  proposal_outcome: H("operate", z.object({ id, outcome: z.enum(["won", "lost", "no_response"]) }), async (s, i) => {
    const p = await s.get<Proposal>("proposals", i.id);
    if (!p) throw new Error("Not found");
    return s.upsert("proposals", { ...p, outcome: i.outcome });
  }),
  record_contract: H("operate", z.object({ clientName: z.string().min(1).max(200), clientEmail: z.string().email().optional(), marketplace: mkt, title: z.string().min(3).max(200), valueUsd: money, dueAt: z.string().optional(), proposalId: z.string().optional(), opportunityId: z.string().optional(), aiAssistanceAuthorized: z.boolean(), requirements: z.array(z.string().max(300)).max(30).optional(), category: cats.optional() }), async (s, i) =>
    E.recordContractOffer(s, i)),
  decide_approval: H("approve", z.object({ id, decision: z.enum(["approved", "rejected", "changes_requested"]), note: z.string().max(1000).optional() }), async (s, i, who) => {
    const r = await E.decideApproval(s, i.id, i.decision, who.id, i.note);
    await E.runJobs(s, 5, 25_000);
    return r;
  }),
  advance_project: H("operate", z.object({ id }), async (s, i, who) => E.advanceProject(s, i.id, who.id)),
  run_queue: H("operate", z.object({ max: z.number().min(1).max(25).default(10) }), async (s, i) => E.runJobs(s, i.max, 45_000)),
  pause_agent: H("emergency_stop", z.object({ id, paused: z.boolean() }), async (s, i, who) => {
    const a = await s.get<Agent>("agents", i.id);
    if (!a) throw new Error("Not found");
    await s.upsert("agents", { ...a, paused: i.paused });
    await emit(s, { agentId: a.id, type: i.paused ? "paused" : "resumed", state: i.paused ? "paused" : "idle", message: `${i.paused ? "Paused" : "Resumed"} by CEO`, simulated: false });
    await audit(s, who.id, i.paused ? "agent.pause" : "agent.resume", "agents", a.id);
    return { ok: true };
  }),
  pause_department: H("emergency_stop", z.object({ id: z.string(), paused: z.boolean() }), async (s, i, who) => {
    const d = (await s.list<Department>("departments")).find((x) => x.id === i.id) ?? (deptById(i.id as Department["id"]) as Department | undefined);
    if (!d) throw new Error("Not found");
    await s.upsert("departments", { ...d, paused: i.paused });
    await audit(s, who.id, i.paused ? "department.pause" : "department.resume", "departments", d.id);
    return { ok: true };
  }),
  global_pause: H("emergency_stop", z.object({ paused: z.boolean() }), async (s, i, who) => {
    await saveSettings(s, { globalPause: i.paused }, who.id);
    await audit(s, who.id, i.paused ? "EMERGENCY_STOP" : "workforce.resume", "system_settings", "settings");
    return { ok: true };
  }),
  set_mode: H("configure", z.object({ mode: z.enum(["observation", "supervised", "authorized"]) }), async (s, i, who) => saveSettings(s, { mode: i.mode }, who.id)),
  request_activation: H("operate", z.object({ id }), async (s, i) => {
    const w = await loadWorkspace(s);
    const net = revenueClasses(financeInput(w)).netCollected;
    const ag = w.agents.find((a) => a.id === i.id);
    if (!ag) throw new Error("Not found");
    return E.requestAgentActivation(s, i.id, projectedMonthlyCost(ag, Number(process.env.XAI_PRICE_OUTPUT_PER_M ?? 15)), agentSlots(net).slots);
  }),
  create_custom_agent: H("configure", z.object({ name: z.string().min(2).max(40), title: z.string().min(2).max(80), department: z.enum(["executive", "sales", "creative", "engineering", "intelligence", "quality"]), skills: z.array(z.enum(["research", "data", "design", "development", "automation", "copy", "sales", "qa", "delivery", "planning", "compliance", "finance"])).min(1), categories: z.array(cats).default([]), focus: z.string().min(10).max(2000), tools: z.array(z.string()).default(["grok.generate", "deliverables.write"]) }), async (s, i, who) => {
    const bad = i.tools.filter((t) => !TOOL_REGISTRY[t]);
    if (bad.length) throw new Error(`Unknown tools: ${bad.join(", ")}`);
    const agents = await getAgents(s);
    const n = agents.length + 1;
    const ag: Agent = {
      id: `GROK-${String(n).padStart(3, "0")}`, name: i.name, title: i.title, department: i.department, responsibilities: [i.title], skills: i.skills, categories: i.categories,
      systemPrompt: buildSystemPrompt(i.name, i.title, deptById(i.department).name, [i.title], i.focus), promptVersion: 1, tools: i.tools, permissions: [], supervisorId: "GROK-001",
      budget: { dailyTokenBudget: 200_000, costLimitUsd: 0.5, timeoutSec: 120, maxRetries: 2 }, enabled: false, core: false, custom: true, paused: false, level: 1, xp: 0, avatarSeed: n * 37, createdAt: nowIso(),
    };
    await s.upsert("agents", ag);
    await audit(s, who.id, "agent.create_custom", "agents", ag.id);
    return ag;
  }),
  request_permission_change: H("configure", z.object({ id, tools: z.array(z.string()).optional(), costLimitUsd: z.number().min(0).max(20).optional(), dailyTokenBudget: z.number().min(1000).max(5_000_000).optional() }), async (s, i) => {
    const a = await s.get<Agent>("agents", i.id);
    if (!a) throw new Error("Not found");
    const patch: Partial<Agent> = { ...(i.tools && { tools: i.tools.filter((t) => TOOL_REGISTRY[t]) }), ...((i.costLimitUsd !== undefined || i.dailyTokenBudget !== undefined) && { budget: { ...a.budget, ...(i.costLimitUsd !== undefined && { costLimitUsd: i.costLimitUsd }), ...(i.dailyTokenBudget !== undefined && { dailyTokenBudget: i.dailyTokenBudget }) } }) };
    const changed = protectedFieldChanges(a, { ...a, ...patch });
    if (!changed.length) throw new Error("No permission changes requested");
    return E.requestApproval(s, { kind: "permission_change", title: `Change ${changed.join(", ")} for ${a.id} ${a.name}`, summary: JSON.stringify(patch), payload: { patch }, requestedBy: "system", entityId: a.id });
  }),
  record_payment: H("finance", z.object({ projectId: z.string().optional(), orderId: z.string().optional(), contractId: z.string().optional(), marketplace: mkt, grossUsd: money.refine((x) => x > 0), reference: z.string().min(3).max(200), marketplaceFeeUsd: money.optional(), processingFeeUsd: money.optional(), payoutConfirmed: z.boolean().default(false) }), async (s, i, who) =>
    E.recordPayment(s, { ...i, verifiedBy: "manual_reconciliation" }, who.id)),
  record_refund: H("finance", z.object({ paymentId: id, amountUsd: money.refine((x) => x > 0), reason: z.string().min(3).max(500) }), async (s, i, who) => E.recordRefund(s, i.paymentId, i.amountUsd, i.reason, who.id)),
  record_expense: H("finance", z.object({ category: z.enum(["api", "hosting", "software", "human_labor", "marketplace_connects", "other"]), amountUsd: money.refine((x) => x > 0), description: z.string().min(2).max(300) }), async (s, i, who) => {
    const e = { id: newId("exp_"), ...i, at: nowIso() };
    await s.upsert("expenses", e);
    await audit(s, who.id, "expense.record", "expenses", e.id, `${i.category} $${i.amountUsd}`);
    return e;
  }),
  record_review: H("approve", z.object({ projectId: id, rating: z.number().min(1).max(5), evidenceUrl: z.string().url() }), async (s, i, who) => E.recordReview(s, i.projectId, i.rating, i.evidenceUrl, who.id)),
  propose_prompt: H("configure", z.object({ agentId: id, title: z.string().min(3).max(120), prompt: z.string().min(20).max(20_000) }), async (s, i) => {
    const v = validatePromptRevision(i.prompt, GUARDRAILS);
    if (!v.ok) throw new Error(v.reason);
    const tr = { id: newId("trn_"), agentId: i.agentId, kind: "prompt_version" as const, title: i.title, detail: "Supervised prompt revision", proposedPrompt: i.prompt, status: "proposed" as const, at: nowIso() };
    await s.upsert("agent_training", tr);
    return tr;
  }),
  test_prompt: H("configure", z.object({ id }), async (s, i) => ({ evalScore: await E.testPromptRevision(s, i.id) })),
  save_settings: H("configure", z.object({
    dailyApiCapUsd: z.number().min(0).max(100).optional(), revenueTargetDaily: z.number().min(0).max(1_000_000).optional(), humanReviewCapacityPerWeek: z.number().min(0).max(1000).optional(), maxRevisions: z.number().min(0).max(5).optional(),
    fees: z.object({ fiverrPct: z.number().min(0).max(1), upworkPct: z.number().min(0).max(1), upworkConnectUsd: z.number().min(0), stripePct: z.number().min(0).max(1), stripeFixedUsd: z.number().min(0) }).optional(),
    portfolio: z.array(z.object({ title: z.string().min(1).max(120), url: z.string().url(), description: z.string().max(500) })).max(50).optional(),
    qualifications: z.array(z.string().min(2).max(300)).max(50).optional(),
    automationScopes: z.array(z.string().regex(/^[a-z]+:[a-z_]+$/)).max(30).optional(),
  }), async (s, i, who) => saveSettings(s, i as Partial<SystemSettings>, who.id)),
  save_secret: H("configure", z.object({ integration: z.enum(["xai", "stripe", "higgsfield", "n8n", "upwork"]), secret: z.string().min(8).max(500) }), async (s, i, who) => {
    const rec: IntegrationRecord = { ...((await s.get<IntegrationRecord>("integrations", i.integration)) ?? { id: i.integration, enabled: true, config: {} }), secretEnc: encryptSecret(i.secret) };
    await s.upsert("integrations", rec);
    await audit(s, who.id, "credential.store", "integrations", i.integration, "encrypted");
    return { ok: true, note: "Stored encrypted. Environment variables take precedence at runtime." };
  }),
  test_integration: H("configure", z.object({ id: z.string() }), async (s, i) => {
    const r = await testIntegration(i.id);
    for (const st of [s, storeFor("live")]) {
      const cur = (await st.get<IntegrationRecord>("integrations", i.id)) ?? { id: i.id, enabled: true, config: {} };
      await st.upsert("integrations", { ...cur, lastTest: { at: nowIso(), ok: r.ok, detail: r.detail } });
    }
    return r;
  }),
  live_readiness: H("view", z.object({}), async () => liveCheck()),
  request_live: H("enable_live", z.object({}), async () => {
    const r = await liveCheck();
    return E.requestApproval(storeFor("live"), { kind: "enable_live", title: "ENABLE LIVE WORKFORCE", summary: r.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.label}: ${c.detail}`).join("\n"), payload: {}, requestedBy: "system", entityId: "enable_live" });
  }),
  decide_live: H("enable_live", z.object({ id, decision: z.enum(["approved", "rejected"]), note: z.string().optional() }), async (_s, i, who) => E.decideApproval(storeFor("live"), i.id, i.decision, who.id, i.note)),
  enable_live: H("enable_live", z.object({}), async (_s, _i, who) => {
    const r = await liveCheck();
    if (!r.ready) throw new Error(`Live workforce cannot be enabled: ${r.checks.filter((c) => !c.ok).map((c) => c.label).join(", ")}`);
    const live = storeFor("live");
    await saveSettings(live, { liveEnabled: true, liveEnabledAt: nowIso(), mode: "supervised" }, who.id);
    await audit(live, who.id, "LIVE_ENABLED", "system_settings", "settings");
    return { ok: true };
  }),
  disable_live: H("enable_live", z.object({}), async (_s, _i, who) => {
    await saveSettings(storeFor("live"), { liveEnabled: false }, who.id);
    (await cookies()).set(ENV_COOKIE, "demo", { httpOnly: true, sameSite: "lax", path: "/" });
    return { ok: true };
  }),
  draft_text: H("operate", z.object({ agentId: id, purpose: z.string().min(3).max(200), prompt: z.string().min(3).max(8000) }), async (s, i) => E.draftText(s, i.agentId, i.purpose, i.prompt)),
  send_client_message: H("operate", z.object({ orderId: id, body: z.string().min(2).max(5000) }), async (s, i) =>
    E.requestApproval(s, { kind: "client_message", title: "Send client message", summary: i.body.slice(0, 300), payload: { orderId: i.orderId, body: i.body }, requestedBy: "GROK-008", entityId: `msg:${i.orderId}:${i.body.length}:${i.body.slice(0, 20)}` })),
  mark_read: H("view", z.object({ ids: z.array(z.string()).optional() }), async (s, i) => {
    const ns = await s.list<Notification>("notifications");
    await s.upsertMany("notifications", ns.filter((n) => !n.read && (!i.ids || i.ids.includes(n.id))).map((n) => ({ ...n, read: true })));
    return { ok: true };
  }),
  ack_celebrations: H("view", z.object({}), async (s) => {
    await s.upsertMany("agent_promotions", (await s.list<AgentPromotion>("agent_promotions")).filter((p) => !p.seen).map((p) => ({ ...p, seen: true })));
    await s.upsertMany("headquarters_upgrades", (await s.list<HeadquartersUpgrade>("headquarters_upgrades")).filter((p) => !p.seen).map((p) => ({ ...p, seen: true })));
    return { ok: true };
  }),
};

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { action?: string; input?: unknown };
    const h = body.action ? ACTIONS[body.action] : undefined;
    if (!h) return NextResponse.json({ error: `Unknown action ${body.action}` }, { status: 400 });
    const who = actor();
    requirePerm(who, h.perm);
    const input = h.schema.parse(body.input ?? {});
    const store = await currentStore();
    const result = await h.run(store, input as never, who);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    return jsonError(e);
  }
}
