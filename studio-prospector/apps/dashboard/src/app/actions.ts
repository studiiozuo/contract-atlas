"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  prisma, COMPANY_STATUSES, Icp, Offer, SendWindow, normalizeDomain, isFreeMailDomain, isRoleAddress, type CompanyStatus,
} from "@sp/db";
import {
  approveMessages, editMessage, readMailConfig, readiness, rejectMessages, resolveStuck, unapproveMessage, workerStatus,
} from "@sp/sender";
import { STALE_AFTER_MS } from "@/lib/data";
import { spawnAgentsCli, spawnSenderCli } from "@/lib/spawn";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });
const Ids = z.array(z.string().min(1).max(64)).min(1).max(500);

function refresh() {
  revalidatePath("/", "layout");
}

// ─── Leads ──────────────────────────────────────────────────────────────────

const NewContact = z.object({
  companyId: z.string().min(1).max(64),
  email: z.email().max(254),
  name: z.string().trim().max(120).optional(),
  role: z.string().trim().max(120).optional(),
});

/** Add a contact by hand, e.g. after the first address bounced. Business addresses only. */
export async function addContact(input: { companyId: string; email: string; name?: string; role?: string }): Promise<ActionResult> {
  const p = NewContact.safeParse({ ...input, email: input.email.trim().toLowerCase() });
  if (!p.success) return fail("Enter a valid email address");
  const { companyId, email } = p.data;
  const domain = email.split("@")[1]!;
  if (isFreeMailDomain(domain)) return fail("That's a personal mailbox; use a business address");
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { domain: true, status: true } });
  if (!company) return fail("Lead not found");
  const sup = await prisma.suppression.findFirst({ where: { value: { in: [email, domain, ...(company.domain ? [company.domain] : [])] } } });
  if (sup) return fail(`${sup.value} is on the suppression list (${sup.reason})`);
  if (await prisma.contact.findFirst({ where: { companyId, email } })) return fail("That contact is already on this lead");
  await prisma.$transaction([
    prisma.contact.create({
      data: { companyId, email, name: p.data.name || null, role: p.data.role || null, emailConfidence: 100, isRoleAddress: isRoleAddress(email) },
    }),
    prisma.leadEvent.create({ data: { companyId, kind: "contact_added", detail: `${email} (added manually)` } }),
  ]);
  refresh();
  const next = company.status === "qualified" ? "; use Research, score & draft to write emails for them" : "";
  return { ok: true, message: `${email} added${next}` };
}

export async function setLeadStatus(ids: string[], status: CompanyStatus, reason?: string): Promise<ActionResult> {
  const p = z.object({ ids: Ids, status: z.enum(COMPANY_STATUSES), reason: z.string().max(500).optional() })
    .safeParse({ ids, status, reason });
  if (!p.success) return fail("Invalid request");
  const leads = await prisma.company.findMany({ where: { id: { in: p.data.ids } }, select: { id: true, status: true } });
  const changing = leads.filter((l) => l.status !== p.data.status);
  const statusReason = p.data.status === "disqualified" || p.data.status === "lost"
    ? p.data.reason?.trim() || "Set manually in the dashboard"
    : null;
  await prisma.$transaction(changing.flatMap((l) => [
    prisma.company.update({ where: { id: l.id }, data: { status: p.data.status, statusReason } }),
    prisma.leadEvent.create({
      data: {
        companyId: l.id,
        kind: "status_changed",
        detail: `${l.status} → ${p.data.status} (manual)${statusReason && p.data.reason ? `: ${statusReason}` : ""}`,
        data: { from: l.status, to: p.data.status, by: "dashboard" },
      },
    }),
  ]));
  refresh();
  return { ok: true, message: changing.length ? `Moved ${changing.length} lead${changing.length === 1 ? "" : "s"} to ${p.data.status}` : "No change" };
}

/** Add the leads' domains to the suppression list, withdraw their unsent emails and disqualify them. */
export async function suppressLeads(ids: string[]): Promise<ActionResult> {
  const p = Ids.safeParse(ids);
  if (!p.success) return fail("Invalid request");
  const leads = await prisma.company.findMany({ where: { id: { in: p.data } }, select: { id: true, domain: true, status: true } });
  let added = 0;
  for (const l of leads) {
    if (l.domain) {
      const r = await prisma.suppression.upsert({
        where: { value: l.domain }, update: {}, create: { kind: "domain", value: l.domain, reason: "manual" },
      });
      if (r) added++;
    }
    await prisma.$transaction([
      prisma.message.updateMany({ where: { companyId: l.id, status: { in: ["draft", "approved"] } }, data: { status: "rejected", error: "Domain suppressed" } }),
      prisma.company.update({ where: { id: l.id }, data: { status: "disqualified", statusReason: "Domain suppressed" } }),
      prisma.leadEvent.create({ data: { companyId: l.id, kind: "suppressed", detail: `Domain ${l.domain ?? "(none)"} added to the suppression list` } }),
    ]);
  }
  refresh();
  return { ok: true, message: `Suppressed ${added} domain${added === 1 ? "" : "s"}; unsent emails withdrawn` };
}

/** Erase leads and everything stored about them (GDPR erasure). Agent run logs keep only the id. */
export async function deleteLeads(ids: string[]): Promise<ActionResult> {
  const p = Ids.safeParse(ids);
  if (!p.success) return fail("Invalid request");
  const sent = await prisma.message.count({ where: { companyId: { in: p.data }, status: { in: ["sent", "replied", "bounced"] } } });
  const r = await prisma.company.deleteMany({ where: { id: { in: p.data } } });
  refresh();
  return {
    ok: true,
    message: `Deleted ${r.count} lead${r.count === 1 ? "" : "s"}${sent ? `. Add them to the suppression list too if they must never be contacted again` : ""}`,
  };
}

// ─── Agents ─────────────────────────────────────────────────────────────────

async function guardRun(needsPlaces: boolean): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    return "Set ANTHROPIC_API_KEY in .env first. (The CLI can use other Claude credentials; the dashboard only starts runs billed to your API key.)";
  }
  if (needsPlaces && !process.env.GOOGLE_PLACES_API_KEY?.trim()) return "Set GOOGLE_PLACES_API_KEY in .env first; the scout needs it to find businesses.";
  const active = await prisma.agentRun.findFirst({
    where: { agent: "orchestrator", status: "running", startedAt: { gte: new Date(Date.now() - STALE_AFTER_MS) } },
  });
  if (active) return "A pipeline run is already in progress. Wait for it to finish (see Agent runs).";
  return null;
}

const RunInput = z.object({
  icp: z.string().trim().min(3, "Describe who to look for").max(300),
  location: z.string().trim().min(2, "Give a location").max(120),
  limit: z.coerce.number().int().min(1).max(100),
  cap: z.coerce.number().positive().max(50),
});

export async function startPipeline(input: z.input<typeof RunInput>): Promise<ActionResult> {
  const p = RunInput.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid input");
  const blocked = await guardRun(true);
  if (blocked) return fail(blocked);
  const r = await spawnAgentsCli([
    "run", `--icp=${p.data.icp}`, `--location=${p.data.location}`, `--limit=${p.data.limit}`, `--cap=${p.data.cap}`,
  ]);
  if (!r.ok) return fail(r.error);
  refresh();
  return { ok: true, message: `Pipeline started. Progress shows under Agent runs; log in ${r.log}` };
}

export async function continueLeads(ids: string[], cap?: number): Promise<ActionResult> {
  const p = Ids.max(100).safeParse(ids);
  if (!p.success) return fail("Pick between 1 and 100 leads");
  const blocked = await guardRun(false);
  if (blocked) return fail(blocked);
  const args = ["continue", ...p.data.map((id) => `--id=${id}`)];
  if (cap) args.push(`--cap=${z.number().positive().max(50).parse(cap)}`);
  const r = await spawnAgentsCli(args);
  if (!r.ok) return fail(r.error);
  refresh();
  return { ok: true, message: `Processing ${p.data.length} lead${p.data.length === 1 ? "" : "s"}. Log in ${r.log}` };
}

const RERUNNABLE = ["orchestrator", "scout", "researcher", "scorer", "copywriter"];

export async function rerunAgentRun(id: string): Promise<ActionResult> {
  const run = await prisma.agentRun.findUnique({ where: { id: z.string().min(1).max(64).parse(id) } });
  if (!run) return fail("Run not found");
  if (!RERUNNABLE.includes(run.agent)) return fail("Only agent and pipeline runs can be re-run");
  if (run.companyId) {
    const lead = await prisma.company.findUnique({ where: { id: run.companyId }, select: { status: true, name: true } });
    if (!lead) return fail("That lead has been deleted");
    if (["contacted", "replied", "won", "lost"].includes(lead.status)) return fail(`${lead.name} is already ${lead.status}; re-running would undo that`);
  }
  const blocked = await guardRun(run.agent === "orchestrator" || run.agent === "scout");
  if (blocked) return fail(blocked);
  const r = await spawnAgentsCli(["rerun", run.id]);
  if (!r.ok) return fail(r.error);
  refresh();
  return { ok: true, message: `Re-run started. Log in ${r.log}` };
}

// ─── Settings ───────────────────────────────────────────────────────────────

const list = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

const SettingsInput = z.object({
  studioName: z.string().trim().min(1).max(120),
  portfolioUrl: z.url({ protocol: /^https?$/ }),
  senderName: z.string().trim().min(1).max(120),
  senderEmail: z.email(),
  postalAddress: z.string().trim().min(5, "A physical postal address is required by CAN-SPAM").max(300),
  icp: Icp,
  offer: Offer.refine((o) => o.priceMax >= o.priceMin, "The top of the price range is below the bottom"),
  tone: z.string().trim().min(1).max(500),
  dailySendCap: z.number().int().min(1).max(500),
  minScore: z.number().int().min(0).max(100),
  followupDays: z.tuple([z.number().int().min(1).max(60), z.number().int().min(2).max(90)])
    .refine(([a, b]) => b > a, "The second follow-up must come after the first"),
  sendSpacingSec: z.object({ min: z.number().int().min(10).max(3600), max: z.number().int().min(10).max(7200) })
    .refine((s) => s.max >= s.min, "Maximum spacing is below the minimum"),
  sendWindow: SendWindow,
});

export async function saveSettings(form: FormData): Promise<ActionResult> {
  const f = (k: string) => String(form.get(k) ?? "");
  const n = (k: string) => (f(k).trim() === "" ? NaN : Number(f(k)));
  const p = SettingsInput.safeParse({
    studioName: f("studioName"),
    portfolioUrl: f("portfolioUrl").trim(),
    senderName: f("senderName"),
    senderEmail: f("senderEmail").trim(),
    postalAddress: f("postalAddress"),
    icp: { industries: list(f("industries")), sizes: list(f("sizes")), locations: list(f("locations")), notes: f("icpNotes").trim() },
    offer: { services: list(f("services")), priceMin: n("priceMin"), priceMax: n("priceMax"), currency: f("currency").trim().toUpperCase() || "USD", pitch: f("pitch").trim() },
    tone: f("tone"),
    dailySendCap: n("dailySendCap"),
    minScore: n("minScore"),
    followupDays: [n("followup1"), n("followup2")],
    sendSpacingSec: { min: n("spacingMin"), max: n("spacingMax") },
    sendWindow: {
      enabled: form.get("windowEnabled") === "on",
      days: form.getAll("windowDay").map(Number),
      start: f("windowStart"),
      end: f("windowEnd"),
      timeZone: f("windowTz").trim(),
    },
  });
  if (!p.success) {
    const i = p.error.issues[0]!;
    const FIELD: Record<string, string> = { sendWindow: "Send hours", sendSpacingSec: "Gap between sends", followupDays: "Follow-ups", offer: "Offer", icp: "Ideal customer" };
    const where = i.path.length ? (FIELD[String(i.path[0])] ?? i.path.join(".")) : "Settings";
    return fail(`${where}: ${i.message}`);
  }
  await prisma.settings.upsert({ where: { id: "default" }, update: p.data, create: { id: "default", ...p.data } });
  refresh();
  return { ok: true, message: "Settings saved" };
}

export async function addSuppression(value: string, reason: string): Promise<ActionResult> {
  const v = value.trim().toLowerCase();
  const isEmail = v.includes("@");
  const parsed = isEmail ? z.email().safeParse(v) : null;
  const domain = isEmail ? null : normalizeDomain(v);
  if (isEmail ? !parsed?.success : !domain) return fail("Enter an email address or a domain such as example.com");
  const r = z.enum(["manual", "unsubscribe", "bounce", "complaint"]).safeParse(reason);
  if (!r.success) return fail("Invalid reason");
  const key = isEmail ? v : domain!;
  await prisma.suppression.upsert({
    where: { value: key }, update: { reason: r.data }, create: { kind: isEmail ? "email" : "domain", value: key, reason: r.data },
  });
  // Withdraw anything unsent to that address or domain.
  const withdrawn = await prisma.message.updateMany({
    where: {
      status: { in: ["draft", "approved"] },
      ...(isEmail ? { contact: { email: key } } : { company: { domain: key } }),
    },
    data: { status: "rejected", error: "Suppressed" },
  });
  refresh();
  return { ok: true, message: `${key} suppressed${withdrawn.count ? `; ${withdrawn.count} unsent email(s) withdrawn` : ""}` };
}

export async function removeSuppression(id: string): Promise<ActionResult> {
  const s = await prisma.suppression.findUnique({ where: { id: z.string().min(1).max(64).parse(id) } });
  if (!s) return fail("Not found");
  // An opt-out has to be honoured: unsubscribes and complaints can't be lifted from here.
  if (s.reason === "unsubscribe" || s.reason === "complaint") {
    return fail(`${s.value} opted out (${s.reason}). Opt-outs stay on the list.`);
  }
  await prisma.suppression.delete({ where: { id: s.id } });
  refresh();
  return { ok: true, message: `${s.value} removed from the suppression list` };
}

// ─── Approval ───────────────────────────────────────────────────────────────

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export async function approveEmails(ids: string[]): Promise<ActionResult> {
  const p = Ids.safeParse(ids);
  if (!p.success) return fail("Invalid request");
  const r = await approveMessages(prisma, p.data);
  refresh();
  if (!r.approved.length) return fail(r.refused[0]?.reason ?? "Nothing to approve");
  return {
    ok: true,
    message: `Approved ${plural(r.approved.length, "email")}${r.refused.length ? `; ${r.refused.length} refused: ${r.refused[0]!.reason}` : ""}`,
  };
}

export async function rejectEmails(ids: string[]): Promise<ActionResult> {
  const p = Ids.safeParse(ids);
  if (!p.success) return fail("Invalid request");
  const r = await rejectMessages(prisma, p.data);
  refresh();
  return r.rejected.length ? { ok: true, message: `Rejected ${plural(r.rejected.length, "email")}` } : fail("Nothing to reject");
}

export async function saveEmail(id: string, subject: string, body: string): Promise<ActionResult> {
  const p = z.object({ id: z.string().min(1).max(64), subject: z.string().max(200), body: z.string().max(5000) }).safeParse({ id, subject, body });
  if (!p.success) return fail("Subject or body is too long");
  const r = await editMessage(prisma, p.data.id, p.data.subject, p.data.body);
  if (!r.ok) return fail(r.error);
  refresh();
  return { ok: true, message: "Saved as draft" };
}

export async function unapproveEmail(id: string): Promise<ActionResult> {
  const ok = await unapproveMessage(prisma, z.string().min(1).max(64).parse(id));
  refresh();
  return ok ? { ok: true, message: "Moved back to drafts" } : fail("It's already being sent or was sent");
}

export async function resolveStuckEmail(id: string, outcome: "sent" | "retry"): Promise<ActionResult> {
  const ok = await resolveStuck(prisma, z.string().min(1).max(64).parse(id), z.enum(["sent", "retry"]).parse(outcome));
  refresh();
  return ok ? { ok: true, message: outcome === "sent" ? "Marked as sent" : "Will be retried" } : fail("Nothing to resolve");
}

// ─── Sender worker ──────────────────────────────────────────────────────────

export async function startSender(): Promise<ActionResult> {
  const problems = await readiness(prisma, readMailConfig());
  if (problems.length) return fail(`Not ready to send: ${problems[0]}${problems.length > 1 ? ` (+${problems.length - 1} more)` : ""}`);
  if ((await workerStatus(prisma)).running) return fail("The sender is already running");
  const r = await spawnSenderCli(["run"]);
  if (!r.ok) return fail(r.error);
  refresh();
  return { ok: true, message: `Sender started. Log in ${r.log}` };
}

export async function stopSender(): Promise<ActionResult> {
  const { running, state } = await workerStatus(prisma);
  if (!running || !state?.pid) return fail("The sender isn't running");
  try {
    process.kill(state.pid, "SIGTERM");
  } catch {
    return fail("Couldn't signal the sender process");
  }
  refresh();
  return { ok: true, message: "Stopping the sender after the current step" };
}
