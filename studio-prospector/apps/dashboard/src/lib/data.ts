// Read-side queries for the dashboard's server components.
import { prisma, COMPANY_STATUSES, Icp, type CompanyStatus, type RunStatus } from "@sp/db";
import { readMailConfig } from "@sp/sender";

const DAY = 86_400_000;
export const AGENT_NAMES = ["scout", "researcher", "scorer", "copywriter"] as const;
/** A run still "running" after this long is treated as dead (crashed or killed). */
export const STALE_AFTER_MS = 2 * 3_600_000;

export function runState(r: { status: RunStatus; startedAt: Date }, now = Date.now()): RunStatus | "stale" {
  return r.status === "running" && now - r.startedAt.getTime() > STALE_AFTER_MS ? "stale" : r.status;
}

// How far along the funnel each status got. Disqualified leads were researched and scored;
// lost leads were at least contacted.
const STAGE_RANK: Record<CompanyStatus, number> = {
  new: 0, researched: 1, disqualified: 1, qualified: 2, contacted: 3, lost: 3, replied: 4, won: 5,
};
export const FUNNEL_STAGES = ["Found", "Researched", "Qualified", "Contacted", "Replied", "Won"] as const;

export async function getOverview() {
  const now = Date.now();
  const since12w = new Date(now - 12 * 7 * DAY);
  const [byStatus, drafts, approved, sent7d, spend30d, recentCompanies, lastRun] = await Promise.all([
    prisma.company.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.message.count({ where: { status: "draft" } }),
    prisma.message.count({ where: { status: "approved" } }),
    prisma.message.count({ where: { sentAt: { gte: new Date(now - 7 * DAY) } } }),
    prisma.agentRun.aggregate({
      where: { agent: { in: [...AGENT_NAMES] }, startedAt: { gte: new Date(now - 30 * DAY) } },
      _sum: { costUsd: true },
    }),
    prisma.company.findMany({ where: { createdAt: { gte: since12w } }, select: { createdAt: true, status: true } }),
    prisma.agentRun.findFirst({ where: { agent: "orchestrator" }, orderBy: { startedAt: "desc" } }),
  ]);

  const counts = Object.fromEntries(COMPANY_STATUSES.map((s) => [s, 0])) as Record<CompanyStatus, number>;
  for (const g of byStatus) counts[g.status] = g._count._all;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const funnel = FUNNEL_STAGES.map((stage, rank) => ({
    stage,
    count: COMPANY_STATUSES.reduce((n, s) => n + (STAGE_RANK[s] >= rank ? counts[s] : 0), 0),
  }));
  const contacted = funnel[3]!.count;
  const replied = funnel[4]!.count;

  // Leads found per week, oldest first, ending with the current week.
  const weekStart = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
    return d.getTime();
  };
  const thisWeek = weekStart(now);
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = thisWeek - (11 - i) * 7 * DAY;
    return { start, week: new Date(start).toLocaleDateString("en-US", { month: "short", day: "numeric" }), found: 0, qualified: 0 };
  });
  for (const c of recentCompanies) {
    const w = weeks.find((x) => x.start === weekStart(c.createdAt.getTime()));
    if (!w) continue;
    w.found++;
    if (STAGE_RANK[c.status] >= 2) w.qualified++;
  }

  return {
    counts,
    total,
    funnel,
    weeks: weeks.map(({ week, found, qualified }) => ({ week, found, qualified })),
    drafts,
    approved,
    sent7d,
    replyRate: contacted ? replied / contacted : null,
    contacted,
    replied,
    spend30d: spend30d._sum.costUsd ?? 0,
    lastRun,
  };
}

export async function listLeads() {
  const rows = await prisma.company.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      score: { select: { total: true } },
      contacts: { select: { name: true, role: true, email: true }, take: 1, orderBy: { createdAt: "asc" } },
      _count: { select: { messages: true } },
    },
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    domain: c.domain,
    industry: c.industry,
    location: c.location,
    size: c.size,
    source: c.source,
    status: c.status,
    statusReason: c.statusReason,
    score: c.score?.total ?? null,
    contact: c.contacts[0] ?? null,
    messages: c._count.messages,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));
}
export type LeadRow = Awaited<ReturnType<typeof listLeads>>[number];

export async function getLead(id: string) {
  const company = await prisma.company.findUnique({
    where: { id },
    include: {
      contacts: { orderBy: { createdAt: "asc" } },
      research: true,
      score: true,
      messages: { include: { contact: true }, orderBy: [{ type: "asc" }, { createdAt: "asc" }] },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!company) return null;
  const runs = await prisma.agentRun.findMany({
    where: { companyId: id, agent: { in: [...AGENT_NAMES] } },
    orderBy: { startedAt: "desc" },
    take: 50,
  });
  const inbound = await prisma.inboundMail.findMany({
    where: { companyId: id, kind: { in: ["reply", "auto_reply", "unsubscribe"] } },
    orderBy: { receivedAt: "desc" },
    take: 20,
  });
  const emails = company.contacts.flatMap((p) => (p.email ? [p.email.toLowerCase()] : []));
  const suppressed = new Set(
    (await prisma.suppression.findMany({ where: { value: { in: emails } }, select: { value: true } })).map((s) => s.value),
  );
  return { company, runs, inbound, suppressed };
}

export async function getPipeline() {
  const rows = await prisma.company.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, name: true, domain: true, industry: true, location: true, status: true, updatedAt: true,
      score: { select: { total: true } },
    },
  });
  return rows.map((r) => ({ ...r, score: r.score?.total ?? null, updatedAt: r.updatedAt.toISOString() }));
}
export type PipelineCard = Awaited<ReturnType<typeof getPipeline>>[number];

const RUN_PAGE = 50;
export async function listRuns(opts: { agent?: string; status?: string; page?: number }) {
  const where = {
    parentId: null,
    ...(opts.agent === "mcp" ? { agent: { startsWith: "mcp:" } } : opts.agent ? { agent: opts.agent } : {}),
    ...(opts.status && opts.status !== "stale" ? { status: opts.status as RunStatus } : {}),
  };
  const page = Math.max(1, opts.page ?? 1);
  const [rows, total] = await Promise.all([
    prisma.agentRun.findMany({
      where,
      orderBy: { startedAt: "desc" },
      skip: (page - 1) * RUN_PAGE,
      take: RUN_PAGE,
      include: { _count: { select: { children: true } } },
    }),
    prisma.agentRun.count({ where }),
  ]);
  const companyIds = [...new Set(rows.map((r) => r.companyId).filter((x): x is string => !!x))];
  const companies = await prisma.company.findMany({ where: { id: { in: companyIds } }, select: { id: true, name: true } });
  const names = new Map(companies.map((c) => [c.id, c.name]));
  return { rows: rows.map((r) => ({ ...r, companyName: r.companyId ? names.get(r.companyId) ?? null : null })), total, page, pages: Math.max(1, Math.ceil(total / RUN_PAGE)) };
}

export async function getRun(id: string) {
  const run = await prisma.agentRun.findUnique({
    where: { id },
    include: { parent: { select: { id: true, agent: true } }, children: { orderBy: { startedAt: "asc" } } },
  });
  if (!run) return null;
  const companyIds = [...new Set([run.companyId, ...run.children.map((c) => c.companyId)].filter((x): x is string => !!x))];
  const companies = await prisma.company.findMany({ where: { id: { in: companyIds } }, select: { id: true, name: true } });
  return { run, companies: new Map(companies.map((c) => [c.id, c.name])) };
}

export async function getSettingsPage() {
  const [settings, suppressions] = await Promise.all([
    prisma.settings.findUnique({ where: { id: "default" } }),
    prisma.suppression.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  return { settings, suppressions };
}

/** Which credentials are configured. Reports presence only, never values. */
export function keyStatus() {
  const has = (k: string) => !!process.env[k]?.trim();
  const mail = readMailConfig();
  const transport = (process.env.MAIL_TRANSPORT || "smtp").toLowerCase();
  return [
    { key: "ANTHROPIC_API_KEY", label: "Anthropic API", set: has("ANTHROPIC_API_KEY"), required: true, use: "Runs the agents" },
    { key: "GOOGLE_PLACES_API_KEY", label: "Google Places API", set: has("GOOGLE_PLACES_API_KEY"), required: true, use: "Scout finds businesses" },
    { key: "HUNTER_API_KEY", label: "Hunter.io", set: has("HUNTER_API_KEY"), required: false, use: "Finds contact emails (optional)" },
    { key: transport === "gmail" ? "GMAIL_*" : "SMTP_*", label: transport === "gmail" ? "Gmail (sending)" : "SMTP (sending)", set: !!mail.transport, required: true, use: "Sends approved emails" },
    { key: transport === "gmail" ? "GMAIL_*" : "IMAP_*", label: transport === "gmail" ? "Gmail (inbox)" : "IMAP (inbox)", set: !!mail.inbox, required: true, use: "Reads replies, bounces and unsubscribes" },
    {
      key: "PUBLIC_BASE_URL", label: "Unsubscribe page", set: !!mail.publicBaseUrl && !!mail.unsubscribeSecret, required: false,
      use: mail.publicBaseUrl ? "One-click unsubscribe links" : "Optional; without it, links are reply-to-unsubscribe",
    },
  ];
}

/** Defaults and warnings for the "Run pipeline" dialog. */
export async function runDialogProps() {
  const s = await prisma.settings.findUnique({ where: { id: "default" } });
  const icp = s ? Icp.safeParse(s.icp) : null;
  const warnings: string[] = [];
  if (!s) warnings.push("Settings are empty. Fill them in first so the copywriter knows your studio and offer.");
  else if (JSON.stringify(s).includes("[")) warnings.push("Some settings still hold placeholders such as [STUDIO NAME]. Drafts will be weaker until you fill them in.");
  if (!process.env.ANTHROPIC_API_KEY?.trim()) warnings.push("ANTHROPIC_API_KEY is not set in .env, so the run will be refused.");
  if (!process.env.GOOGLE_PLACES_API_KEY?.trim()) warnings.push("GOOGLE_PLACES_API_KEY is not set in .env, so the scout can't search.");
  const cap = Number(process.env.RUN_COST_CAP_USD);
  return {
    defaults: {
      icp: icp?.success ? [icp.data.industries.join(", "), icp.data.sizes.length ? `${icp.data.sizes.join("/")} staff` : ""].filter(Boolean).join(", ") : "",
      location: icp?.success ? icp.data.locations[0] ?? "" : "",
    },
    defaultCap: Number.isFinite(cap) && cap > 0 ? cap : 2,
    warnings,
  };
}
