import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@sp/db";
import { describeWindow, inWindow, nextOpening, parseWindow, planQueue, previewMessages, readMailConfig, readiness, sentToday, workerStatus } from "@sp/sender";
import { Empty, PageHeader, Panel } from "@/components/page-header";
import { fmtAgo } from "@/lib/format";
import { ApproveAllButton, EmailCard } from "./email-card";
import { QueueTable, SenderPanel } from "./sender-panel";

export const metadata: Metadata = { title: "Approval queue" };

const ORDER = { initial: 0, followup1: 1, followup2: 2 } as const;

export default async function ApprovalsPage() {
  const mail = readMailConfig();
  const [drafts, queue, worker, problems, today, settings] = await Promise.all([
    prisma.message.findMany({
      where: { status: "draft" },
      include: {
        company: { select: { id: true, name: true, domain: true, status: true, score: { select: { total: true } } } },
        contact: { select: { name: true, role: true, email: true, isRoleAddress: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    planQueue(prisma),
    workerStatus(prisma),
    readiness(prisma, mail),
    sentToday(prisma),
    prisma.settings.findUnique({ where: { id: "default" }, select: { dailySendCap: true, followupDays: true, sendWindow: true } }),
  ]);
  const previews = await previewMessages(prisma, mail, drafts.map((d) => d.id));
  const setupProblems = new Set(problems);
  const win = parseWindow(settings?.sendWindow);
  const now = new Date();
  const fu = Array.isArray(settings?.followupDays) ? (settings.followupDays as number[]) : [4, 9];

  const groups = new Map<string, typeof drafts>();
  for (const d of drafts) groups.set(d.companyId, [...(groups.get(d.companyId) ?? []), d]);

  return (
    <>
      <PageHeader
        title="Approval queue"
        description={`${drafts.length} draft${drafts.length === 1 ? "" : "s"} for ${groups.size} lead${groups.size === 1 ? "" : "s"}. Nothing is sent until you approve it.`}
      />

      <SenderPanel
        s={{
          running: worker.running,
          problems,
          sentToday: today,
          cap: settings?.dailySendCap ?? 30,
          nextSendAt: worker.state?.nextSendAt?.toISOString() ?? null,
          lastInboxCheckAt: worker.state?.lastInboxCheckAt?.toISOString() ?? null,
          lastError: worker.state?.lastError ?? null,
          sendHours: describeWindow(win),
          windowOpensAt: inWindow(win, now) ? null : nextOpening(win, now).toISOString(),
          unsubscribeMode: mail.publicBaseUrl ? `one-click page at ${mail.publicBaseUrl}/u/…` : "reply-to-unsubscribe (mailto:), handled by the inbox check",
        }}
      />

      <h2 className="mt-8 mb-3 text-sm font-semibold">Drafts to review</h2>
      <div className="grid gap-4">
        {groups.size === 0 && <Panel><Empty>No drafts waiting.</Empty></Panel>}
        {[...groups.values()].map((msgs) => {
          const first = msgs[0]!;
          const sorted = [...msgs].sort((a, b) => ORDER[a.type] - ORDER[b.type]);
          return (
            <Panel
              key={first.companyId}
              title={<Link href={`/leads/${first.company.id}`} className="hover:underline">{first.company.name}</Link>}
              description={[
                first.company.domain,
                first.company.score ? `score ${first.company.score.total}` : null,
                first.contact ? `to ${first.contact.name ?? ""} <${first.contact.email ?? "no email"}>${first.contact.isRoleAddress ? " (role inbox)" : ""}` : "no contact",
                `drafted ${fmtAgo(first.createdAt)}`,
              ].filter(Boolean).join(" · ")}
              actions={sorted.length > 1 ? <ApproveAllButton ids={sorted.map((m) => m.id)} /> : null}
            >
              <ol className="grid gap-3 lg:grid-cols-3">
                {sorted.map((m) => (
                  <EmailCard
                    key={m.id}
                    m={{
                      id: m.id, type: m.type, status: m.status, subject: m.subject, body: m.body, error: m.error,
                      // Settings problems are listed once, in the Sender panel; cards show the email's own.
                      preview: (({ subject, text, problems: ps }) => ({ subject, text, problems: ps.filter((x) => !setupProblems.has(x)) }))(
                        previews.get(m.id) ?? { subject: m.subject, text: m.body, problems: [] },
                      ),
                      when: m.type === "initial" ? "Sent in the next free slot after approval"
                        : `Sent ${m.type === "followup1" ? fu[0] : fu[1]} days after the first email, only if they haven't replied`,
                    }}
                  />
                ))}
              </ol>
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-8" title="Approved" description="In the order they'll go out. Take one back to draft any time before it's sent." bodyClassName="p-0">
        <QueueTable rows={queue.map((q) => ({ ...q, dueAt: q.dueAt?.toISOString() ?? null }))} />
      </Panel>
    </>
  );
}
