import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Film, Mail, UserRound } from "lucide-react";
import { prisma, ScoreBreakdown, SCORE_MAX } from "@sp/db";
import { ExtLink, Field, Meter, WithPlaceholders } from "@/components/bits";
import { Empty, PageHeader, Panel } from "@/components/page-header";
import { getLead, runState } from "@/lib/data";
import { fmtDate, fmtDateTime, fmtUsd } from "@/lib/format";
import { CompanyStatusBadge, MessageStatusBadge, RunStatusBadge } from "@/lib/status";
import { AddContact } from "./add-contact";
import { LeadActions } from "./lead-actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = await prisma.company.findUnique({ where: { id: (await params).id }, select: { name: true } });
  return { title: c?.name ?? "Lead" };
}

const COMPONENT_LABEL: Record<keyof typeof SCORE_MAX, string> = {
  industryFit: "Industry fit",
  videoGap: "Video gap",
  budgetSignals: "Budget signals",
  triggers: "Recent triggers",
  contactFound: "Contact found",
};
const MESSAGE_LABEL = { initial: "First email", followup1: "Follow-up 1", followup2: "Follow-up 2" } as const;

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const data = await getLead((await params).id);
  if (!data) notFound();
  const { company: c, runs, inbound, suppressed } = data;
  const bounced = new Set(c.messages.filter((m) => m.status === "bounced").map((m) => m.contactId));
  const usable = c.contacts.some((p) => p.email && !bounced.has(p.id) && !suppressed.has(p.email.toLowerCase()));
  const INBOUND_LABEL: Record<string, string> = { reply: "Reply", auto_reply: "Auto-reply", unsubscribe: "Unsubscribe" };
  const settings = await prisma.settings.findUnique({ where: { id: "default" }, select: { minScore: true, followupDays: true } });
  const minScore = settings?.minScore ?? 60;
  const ORDER = { initial: 0, followup1: 1, followup2: 2 } as const;
  const messages = [...c.messages].sort((a, b) => ORDER[a.type] - ORDER[b.type]);
  const breakdown = c.score ? ScoreBreakdown.safeParse(c.score.breakdown) : null;
  const r = c.research;
  const embeds = asArray(r?.videoEmbeds) as { provider?: string; url?: string }[];
  const social = Object.entries(asRecord(r?.socialPresence)).filter(([, v]) => typeof v === "string") as [string, string][];
  const triggers = asArray(r?.recentTriggers) as { type?: string; detail?: string; source?: string; date?: string }[];
  const pains = asArray(r?.painPoints).filter((x): x is string => typeof x === "string");
  const sources = asArray(r?.sourcesFetched).filter((x): x is string => typeof x === "string");

  const timeline = [
    ...c.events.map((e) => ({ id: e.id, at: e.createdAt, title: e.kind.replace(/_/g, " "), detail: e.detail, run: null })),
    ...runs.map((run) => ({ id: run.id, at: run.startedAt, title: `${run.agent} agent`, detail: run.error, run })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <>
      <Link href="/leads" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3" /> Leads
      </Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{c.name} <CompanyStatusBadge status={c.status} /></span>}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {c.website || c.domain ? <ExtLink href={c.website ?? `https://${c.domain}`} /> : "No website"}
            {c.statusReason && <span>· {c.statusReason}</span>}
          </span>
        }
        actions={<LeadActions id={c.id} name={c.name} status={c.status} canProcess={["new", "researched", "qualified"].includes(c.status)} />}
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
        <div className="grid min-w-0 gap-4">
          <Panel title="Company">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Industry">{c.industry}</Field>
              <Field label="Location">{c.location}</Field>
              <Field label="Size">{c.size}</Field>
              <Field label="Source">{c.source}{c.sourceRef ? <span className="block truncate text-xs text-muted-foreground" title={c.sourceRef}>{c.sourceRef}</span> : null}</Field>
            </dl>
            <div className="mt-4 border-t pt-4">
              <h3 className="mb-2 text-xs font-medium text-muted-foreground">Contacts</h3>
              {c.contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No contact found yet.</p>
              ) : (
                <ul className="grid gap-2">
                  {c.contacts.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <span className="flex items-center gap-1.5 font-medium"><UserRound aria-hidden className="size-4 text-muted-foreground" />{p.name ?? "Unnamed"}</span>
                      {p.role && <span className="text-muted-foreground">{p.role}</span>}
                      {p.email && <span className="flex items-center gap-1.5"><Mail aria-hidden className="size-3.5 text-muted-foreground" />{p.email}</span>}
                      {p.emailConfidence !== null && <span className="text-xs text-muted-foreground tabular">{p.emailConfidence}% confidence</span>}
                      {p.isRoleAddress && <span className="rounded border px-1.5 text-xs text-muted-foreground">role inbox</span>}
                      {p.linkedinUrl && <ExtLink href={p.linkedinUrl} className="text-xs">LinkedIn</ExtLink>}
                      {bounced.has(p.id) ? (
                        <span className="rounded border border-critical/40 px-1.5 text-xs text-critical">bounced</span>
                      ) : p.email && suppressed.has(p.email.toLowerCase()) ? (
                        <span className="rounded border px-1.5 text-xs text-muted-foreground">suppressed</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {!["won", "lost", "disqualified"].includes(c.status) && (
                <AddContact
                  companyId={c.id}
                  hint={!usable && c.contacts.length > 0 ? "No one left to write to: add another business address to draft new emails." : undefined}
                />
              )}
            </div>
          </Panel>

          {inbound.length > 0 && (
            <Panel title="Replies" description="From your inbox. Answer them from your own mail client.">
              <ol className="grid gap-3">
                {inbound.map((m) => (
                  <li key={m.id} className="rounded-md border px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span><span className="font-medium text-foreground">{INBOUND_LABEL[m.kind] ?? m.kind}</span>{m.fromAddress ? ` from ${m.fromAddress}` : ""}</span>
                      <time dateTime={m.receivedAt.toISOString()}>{fmtDateTime(m.receivedAt)}</time>
                    </div>
                    {m.snippet && (
                      <blockquote className="mt-1.5 border-l-2 pl-3 text-sm leading-relaxed whitespace-pre-wrap">{m.snippet}</blockquote>
                    )}
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          <Panel title="Research" description={r ? `Updated ${fmtDate(r.updatedAt)}` : undefined}>
            {!r ? (
              <Empty>Not researched yet.</Empty>
            ) : (
              <div className="grid gap-4">
                {r.websiteSummary && <p className="text-sm leading-relaxed">{r.websiteSummary}</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Film aria-hidden className="size-3.5" />Video on site</h3>
                    <p className="text-sm">{r.hasVideoOnSite === null ? "Unknown" : r.hasVideoOnSite ? `Yes, ${embeds.length} embed${embeds.length === 1 ? "" : "s"}` : "None found"}</p>
                    {r.videoQualityNotes && <p className="mt-1 text-sm text-muted-foreground">{r.videoQualityNotes}</p>}
                    {embeds.length > 0 && (
                      <ul className="mt-1 grid gap-0.5 text-xs">
                        {embeds.map((e, i) => <li key={i} className="min-w-0"><ExtLink href={e.url}>{`${e.provider ?? "video"}: ${e.url ?? ""}`}</ExtLink></li>)}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h3 className="mb-1 text-xs font-medium text-muted-foreground">Social presence</h3>
                    {social.length ? (
                      <ul className="grid gap-0.5 text-sm">
                        {social.map(([k, v]) => <li key={k} className="flex min-w-0 gap-2"><span className="w-20 shrink-0 capitalize text-muted-foreground">{k}</span><ExtLink href={v} /></li>)}
                      </ul>
                    ) : <p className="text-sm text-muted-foreground">None found</p>}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-1 text-xs font-medium text-muted-foreground">Recent triggers</h3>
                    {triggers.length ? (
                      <ul className="grid gap-1.5 text-sm">
                        {triggers.map((t, i) => (
                          <li key={i}>
                            <span className="mr-1.5 rounded border px-1.5 text-xs text-muted-foreground">{(t.type ?? "other").replace(/_/g, " ")}</span>
                            {t.detail}
                            {t.date && <span className="text-xs text-muted-foreground"> · {t.date}</span>}
                            {t.source && <> · <ExtLink href={t.source} className="text-xs">source</ExtLink></>}
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-sm text-muted-foreground">None found</p>}
                  </div>
                  <div>
                    <h3 className="mb-1 text-xs font-medium text-muted-foreground">Pain points</h3>
                    {pains.length ? <ul className="list-disc space-y-1 pl-4 text-sm">{pains.map((p, i) => <li key={i}>{p}</li>)}</ul> : <p className="text-sm text-muted-foreground">None noted</p>}
                  </div>
                </div>
                {sources.length > 0 && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Pages read ({sources.length})</summary>
                    <ul className="mt-1 grid gap-0.5">{sources.map((s) => <li key={s}><ExtLink href={s} /></li>)}</ul>
                  </details>
                )}
              </div>
            )}
          </Panel>

          <Panel title="Emails" description="Placeholders are filled in from Settings when an email is sent.">
            {messages.length === 0 ? (
              <Empty>No emails drafted.</Empty>
            ) : (
              <ol className="grid gap-3">
                {messages.map((m) => (
                  <li key={m.id} className="rounded-md border">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
                      <span className="text-sm font-medium">{MESSAGE_LABEL[m.type]}</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {m.sentAt ? `Sent ${fmtDateTime(m.sentAt)}` : m.scheduledAt ? `Scheduled ${fmtDateTime(m.scheduledAt)}` : null}
                        <MessageStatusBadge status={m.status} />
                      </span>
                    </div>
                    <div className="px-3 py-2">
                      <div className="text-xs text-muted-foreground">To {m.contact?.email ?? "—"}</div>
                      <div className="mt-1 text-sm font-medium">{m.subject}</div>
                      <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap"><WithPlaceholders text={m.body} /></p>
                      {m.error && <p className="mt-2 text-xs text-critical">{m.error}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="grid min-w-0 content-start gap-4">
          <Panel title="Score">
            {!c.score ? (
              <Empty>Not scored yet.</Empty>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="tabular text-4xl font-semibold tracking-tight">{c.score.total}</span>
                  <span className="text-sm text-muted-foreground">/ 100</span>
                  <span className="ml-auto text-xs text-muted-foreground">Threshold {minScore}</span>
                </div>
                <div className="relative mt-2 h-2 rounded-full bg-muted" aria-hidden>
                  <div className="h-full rounded-full bg-signal" style={{ width: `${c.score.total}%` }} />
                  <div className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `${minScore}%` }} title={`Threshold ${minScore}`} />
                </div>
                {breakdown?.success && (
                  <div className="mt-5 grid gap-3">
                    {(Object.keys(COMPONENT_LABEL) as (keyof typeof COMPONENT_LABEL)[]).map((k) => (
                      <Meter key={k} label={COMPONENT_LABEL[k]} value={breakdown.data[k].points} max={breakdown.data[k].max} note={breakdown.data[k].note} />
                    ))}
                  </div>
                )}
                <p className="mt-4 border-t pt-3 text-sm leading-relaxed text-muted-foreground">{c.score.reasoning}</p>
              </>
            )}
          </Panel>

          <Panel title="Timeline" bodyClassName="p-0">
            {timeline.length === 0 ? <Empty>Nothing yet.</Empty> : (
              <ol className="max-h-[32rem] overflow-y-auto">
                {timeline.map((t) => (
                  <li key={t.id} className="border-b px-4 py-2.5 last:border-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium capitalize">{t.title}</span>
                      <time className="text-xs whitespace-nowrap text-muted-foreground" dateTime={t.at.toISOString()}>{fmtDateTime(t.at)}</time>
                    </div>
                    {t.run && (
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        <RunStatusBadge status={runState(t.run)} />
                        <span className="tabular">{fmtUsd(t.run.costUsd)}</span>
                        <Link href={`/runs/${t.run.id}`} className="ml-auto hover:text-foreground hover:underline">Details</Link>
                      </div>
                    )}
                    {t.detail && <p className="mt-0.5 text-xs text-muted-foreground">{t.detail}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
