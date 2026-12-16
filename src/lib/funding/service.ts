import "server-only";
// Business rules shared by the API and the agents: outreach approval and sending, deal stage
// movement with evidence requirements, response handling and header metrics.
import { db } from "../db";
import { blockingFlags, EMAIL_RE, outreachComplianceFlags, ptDate } from "./engine";
import { gmailConfigured, sendEmail } from "./gmail";
import {
  addTransaction,
  audit,
  contactsFor,
  ensureDeal,
  getComm,
  getDeal,
  getFundingSettings,
  getLead,
  listComms,
  listDeals,
  listLeads,
  listTransactions,
  saveComm,
  saveDeal,
  saveLead,
} from "./repo";
import {
  CAPITAL_CLASS,
  DEAL_STAGES,
  EVIDENCE_STAGES,
  POSITIVE_RESPONSES,
  type ArchiveStatus,
  type Communication,
  type DealStage,
  type Evidence,
  type FundingDeal,
  type ResponseClass,
} from "./types";

const now = () => new Date().toISOString();
export class RuleError extends Error {}

// ------------------------------------------------------------------ outreach
/**
 * Founder approval of a drafted message. Runs every guard, then sends through Gmail when it is
 * connected (email channel), otherwise leaves the message approved for the founder to send by hand
 * and mark as sent. Claiming the record as "sending" before the API call makes a retry safe: a
 * message is never sent twice.
 */
export async function approveAndSend(commId: string, actor = "founder", edits?: { subject?: string; body?: string; to?: string }): Promise<Communication> {
  const c = await getComm(commId);
  if (!c) throw new RuleError("Message not found");
  if (c.direction !== "outbound") throw new RuleError("Only outbound messages can be approved");
  if (c.status === "sent" || c.status === "sending") return c;
  if (c.status !== "draft" && c.status !== "approved" && c.status !== "failed") throw new RuleError(`Message is ${c.status}`);
  const lead = await getLead(c.leadId);
  if (!lead) throw new RuleError("Lead not found");
  if (lead.contactStatus === "opted_out" || lead.contactStatus === "declined") throw new RuleError("This investor declined or opted out — outreach is blocked");
  const settings = await getFundingSettings();

  if (edits?.subject !== undefined) c.subject = edits.subject;
  if (edits?.body !== undefined) c.body = edits.body;
  if (edits?.to !== undefined) c.to = edits.to.trim() || undefined;
  c.complianceFlags = outreachComplianceFlags(`${c.subject ?? ""}\n${c.body}`, lead.fundingType, settings.compliance.exemption);
  const blocking = blockingFlags(c.complianceFlags);
  if (blocking.length) {
    await saveComm(c);
    throw new RuleError(`Blocked by compliance check: ${blocking.join("; ")}`);
  }

  // contact must not have opted out
  const contacts = await contactsFor(lead.id);
  if (c.to && contacts.some((x) => x.optedOut && x.value.toLowerCase() === c.to!.toLowerCase())) throw new RuleError("Recipient opted out");

  // duplicate-outreach guard: no second first-touch to the same address
  const all = await listComms();
  if (c.kind === "initial_outreach" && c.to) {
    const dup = all.find((x) => x.id !== c.id && x.direction === "outbound" && (x.status === "sent" || x.status === "sending") && x.to?.toLowerCase() === c.to!.toLowerCase());
    if (dup) throw new RuleError(`Duplicate outreach: ${c.to} was already contacted on ${dup.sentAt?.slice(0, 10) ?? "an earlier date"}`);
  }

  c.status = "approved";
  c.approvedAt = now();
  await saveComm(c);
  await audit(actor, "outreach.approve", "communication", c.id, `${lead.name}: ${c.subject ?? c.kind}`);

  const canSend = c.channel === "email" && c.to && EMAIL_RE.test(c.to) && gmailConfigured();
  if (!canSend) {
    await saveLead({ ...lead, contactStatus: "approved", nextAction: c.channel === "email" && !c.to ? "Add a recipient email, then send" : "Send the approved message and mark it as sent" });
    return c;
  }
  // daily send limit (Pacific day)
  const today = ptDate(new Date());
  const sentToday = all.filter((x) => x.direction === "outbound" && x.sentAt && ptDate(new Date(x.sentAt)) === today).length;
  if (sentToday >= settings.outreach.dailySendLimit) {
    await saveLead({ ...lead, contactStatus: "approved", nextAction: "Approved — daily send limit reached; the Follow-Up agent sends it tomorrow" });
    return c;
  }
  return sendApproved(c, actor);
}

/** Send an already-approved email. Idempotent. */
export async function sendApproved(c: Communication, actor: string): Promise<Communication> {
  if (c.status !== "approved" || !c.approvedAt) return c;
  c.status = "sending";
  await saveComm(c);
  try {
    const prior = c.kind !== "initial_outreach" ? (await listComms()).find((x) => x.leadId === c.leadId && x.gmailThreadId && x.direction === "outbound" && x.status === "sent") : undefined;
    const res = await sendEmail({ to: c.to!, subject: c.subject ?? "Bathtub CEOs", body: c.body, threadId: prior?.gmailThreadId });
    c.status = "sent";
    c.sentAt = now();
    c.gmailMessageId = res.id;
    c.gmailThreadId = res.threadId;
    c.error = undefined;
    await saveComm(c);
    await audit(actor, "outreach.sent", "communication", c.id, `to ${c.to}`);
    await markContacted(c);
  } catch (e) {
    c.status = "failed";
    c.error = e instanceof Error ? e.message : String(e);
    await saveComm(c);
    await audit(actor, "outreach.failed", "communication", c.id, c.error);
  }
  return c;
}

/** Founder sent the message outside Gmail (LinkedIn, own mail client). */
export async function markSentManually(commId: string, actor = "founder") {
  const c = await getComm(commId);
  if (!c) throw new RuleError("Message not found");
  if (c.status === "sent") return c;
  if (c.status !== "approved") throw new RuleError("Approve the message first");
  c.status = "sent";
  c.sentAt = now();
  await saveComm(c);
  await audit(actor, "outreach.sent_manually", "communication", c.id);
  await markContacted(c);
  return c;
}

async function markContacted(c: Communication) {
  const lead = await getLead(c.leadId);
  if (!lead) return;
  const deal = await ensureDeal(lead, "system");
  if (deal.stage === "qualified") await moveStage(deal.id, "contacted", "system", { reason: "Outreach sent" });
  const fresh = await getDeal(deal.id);
  if (fresh) await saveDeal({ ...fresh, lastCommunicationAt: c.sentAt });
  const l2 = (await getLead(c.leadId))!;
  await saveLead({ ...l2, contactStatus: l2.contactStatus === "responded" ? "responded" : "contacted", nextAction: `Await reply; follow up after ${(await getFundingSettings()).outreach.followUpAfterDays[0]} days` });
}

// ------------------------------------------------------------------ stages
export async function moveStage(
  dealId: string,
  stage: DealStage,
  actor: string,
  opts: { reason?: string; evidence?: Omit<Evidence, "at"> & { amount: number } } = {},
): Promise<FundingDeal> {
  const d = await getDeal(dealId);
  if (!d) throw new RuleError("Deal not found");
  if (!DEAL_STAGES.includes(stage)) throw new RuleError("Unknown stage");
  const next: FundingDeal = { ...d, archived: undefined, archivedReason: undefined };
  if (EVIDENCE_STAGES.includes(stage)) {
    const ev = opts.evidence;
    const needsFunds = stage === "funded";
    if (!ev || !ev.confirmedByFounder || !(ev.amount > 0) || !ev.reference.trim()) {
      throw new RuleError(
        needsFunds
          ? "Funded requires the amount received, a reference to the cleared-funds evidence (e.g. bank confirmation) and founder confirmation"
          : "Commitment requires the committed amount, a reference to a signed document or written commitment, and founder confirmation",
      );
    }
    if (!actor.startsWith("founder")) throw new RuleError("Only the founder can confirm commitments and received funds");
    if (needsFunds && ev.kind !== "bank_confirmation" && ev.kind !== "founder_confirmation") throw new RuleError("Funded requires bank confirmation of cleared funds");
    const stamped = { ...ev, at: now() };
    if (stage === "commitment_received" || !d.commitmentEvidence) next.commitmentEvidence = stage === "funded" ? { ...stamped, kind: d.commitmentEvidence?.kind ?? "founder_confirmation" } : stamped;
    if (stage === "funded") next.fundedEvidence = stamped;
    const lead = await getLead(d.leadId);
    const fundingType = lead?.fundingType ?? d.fundingType;
    await addTransaction({
      dealId: d.id,
      leadId: d.leadId,
      kind: stage === "funded" ? "receipt" : "commitment",
      capitalClass: CAPITAL_CLASS[fundingType],
      fundingType,
      amount: ev.amount,
      date: now(),
      evidence: stamped,
    });
    if (stage === "funded" && !d.commitmentEvidence) {
      await addTransaction({ dealId: d.id, leadId: d.leadId, kind: "commitment", capitalClass: CAPITAL_CLASS[fundingType], fundingType, amount: ev.amount, date: now(), evidence: stamped });
    }
  } else if (d.stage === "funded" || d.stage === "commitment_received") {
    if (!actor.startsWith("founder")) throw new RuleError("Only the founder can move a committed deal back");
  }
  next.stage = stage;
  next.hot = stage === "responded" ? next.hot : false;
  next.stageHistory = [...d.stageHistory, { stage, at: now(), by: actor, reason: opts.reason }];
  await saveDeal(next);
  // keep the lead's contact status in step with the deal
  const l = await getLead(d.leadId);
  if (l) {
    const order = DEAL_STAGES.indexOf(stage);
    const cs = order >= DEAL_STAGES.indexOf("responded") ? "responded" : order >= DEAL_STAGES.indexOf("contacted") ? "contacted" : l.contactStatus;
    const keep = l.contactStatus === "opted_out" || l.contactStatus === "declined";
    await saveLead({ ...l, contactStatus: keep ? l.contactStatus : cs, nextAction: next.nextAction ?? `Deal: ${stage.replace(/_/g, " ")}` });
  }
  await audit(actor, "deal.stage", "deal", d.id, `${d.stage} → ${stage}${opts.reason ? ` (${opts.reason})` : ""}`);
  return next;
}

export async function archiveDeal(dealId: string, status: ArchiveStatus, actor: string, reason?: string) {
  const d = await getDeal(dealId);
  if (!d) throw new RuleError("Deal not found");
  const next = { ...d, archived: status, archivedReason: reason, hot: false, stageHistory: [...d.stageHistory, { stage: status, at: now(), by: actor, reason }] };
  await saveDeal(next);
  await audit(actor, "deal.archive", "deal", d.id, `${status}${reason ? `: ${reason}` : ""}`);
  return next;
}

// ------------------------------------------------------------------ responses
/** Apply a classified inbound reply to the lead and deal. Positive replies float to the top. */
export async function applyResponse(inbound: Communication, cls: ResponseClass, actor: string) {
  const lead = await getLead(inbound.leadId);
  if (!lead) return;
  const at = inbound.receivedAt ?? now();
  if (cls === "not_interested" || cls === "opt_out") {
    await saveLead({ ...lead, contactStatus: cls === "opt_out" ? "opted_out" : "declined", lastResponse: cls, nextAction: "Closed — do not contact again" });
    // cancel queued drafts so nothing else goes out
    for (const c of (await listComms()).filter((x) => x.leadId === lead.id && x.direction === "outbound" && (x.status === "draft" || x.status === "approved"))) {
      await saveComm({ ...c, status: "cancelled" });
    }
    if (cls === "opt_out") {
      // every known channel for this lead is opted out
      for (const c of await contactsFor(lead.id)) await db.upsert("investor_contacts", { ...c, optedOut: true, updatedAt: now() });
    }
    const deal = (await listDeals()).find((d) => d.leadId === lead.id);
    if (deal) await archiveDeal(deal.id, "declined", actor, cls === "opt_out" ? "Opted out" : "Not interested");
    return;
  }
  if (cls === "no_response") return;
  const deal = await ensureDeal(lead, actor);
  const fresh = (await getDeal(deal.id))!;
  const positive = POSITIVE_RESPONSES.includes(cls);
  const order = DEAL_STAGES.indexOf(fresh.stage);
  if (positive && order < DEAL_STAGES.indexOf("responded")) await moveStage(deal.id, "responded", actor, { reason: `Reply: ${cls.replace(/_/g, " ")}` });
  const d2 = (await getDeal(deal.id))!;
  const nextAction =
    cls === "meeting_requested"
      ? "Reply with times and book the meeting today"
      : cls === "information_requested"
        ? "Send the requested information"
        : cls === "reviewing_materials"
          ? "Confirm materials received; offer a 20-minute call"
          : cls === "referred"
            ? "Reach the referred contact (warm introduction)"
            : "Reply today and propose a short call";
  await saveDeal({ ...d2, archived: undefined, hot: positive, lastCommunicationAt: at, nextAction, nextActionDue: now() });
  await saveLead({ ...lead, contactStatus: "responded", lastResponse: cls, nextAction });
}

// ------------------------------------------------------------------ header metrics
export async function headerMetrics() {
  const [s, deals, tx, leads, comms] = await Promise.all([getFundingSettings(), listDeals(), listTransactions(), listLeads(), listComms()]);
  const sum = (kind: "commitment" | "receipt", cls?: string) => tx.filter((t) => t.kind === kind && (!cls || t.capitalClass === cls)).reduce((a, t) => a + t.amount, 0);
  const active = deals.filter((d) => !d.archived && d.stage !== "funded");
  const meetingsHeld = deals.filter((d) => !d.archived && DEAL_STAGES.indexOf(d.stage) >= DEAL_STAGES.indexOf("meeting_booked")).length;
  const byClass = (["equity", "debt", "commercial_revenue", "sponsorship", "grant"] as const).map((k) => ({ capitalClass: k, committed: sum("commitment", k), received: sum("receipt", k) }));
  return {
    targetUsd: s.targetUsd,
    deadline: s.deadline,
    committed: sum("commitment"),
    received: sum("receipt"),
    byClass,
    pipelineValue: active.reduce((a, d) => a + (d.potentialAmount ?? 0), 0),
    pipelineDealsWithoutAmount: active.filter((d) => !d.potentialAmount).length,
    qualifiedLeads: leads.filter((l) => l.status === "qualified" || l.status === "in_pipeline").length,
    totalLeads: leads.length,
    meetings: meetingsHeld,
    outreachSent: comms.filter((c) => c.direction === "outbound" && c.status === "sent").length,
    gmail: gmailConfigured(),
  };
}
