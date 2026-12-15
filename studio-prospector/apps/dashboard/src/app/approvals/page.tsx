import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "lucide-react";
import { WithPlaceholders } from "@/components/bits";
import { Empty, PageHeader, Panel } from "@/components/page-header";
import { getApprovalQueue } from "@/lib/data";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { MessageStatusBadge } from "@/lib/status";

export const metadata: Metadata = { title: "Approval queue" };

const LABEL = { initial: "First email", followup1: "Follow-up 1", followup2: "Follow-up 2" } as const;
type Msg = Awaited<ReturnType<typeof getApprovalQueue>>["drafts"][number];

function groupByLead(msgs: Msg[]) {
  const m = new Map<string, Msg[]>();
  for (const x of msgs) m.set(x.companyId, [...(m.get(x.companyId) ?? []), x]);
  return [...m.values()];
}

export default async function ApprovalsPage() {
  const { drafts, approved } = await getApprovalQueue();
  const groups = groupByLead(drafts);
  return (
    <>
      <PageHeader
        title="Approval queue"
        description={`${drafts.length} draft${drafts.length === 1 ? "" : "s"} for ${groups.length} lead${groups.length === 1 ? "" : "s"}. Nothing is sent until you approve it.`}
      />
      <p className="mb-4 flex items-start gap-2 rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        Read-only for now. Editing, approving and rejecting arrive with sending in the next phase.
      </p>

      <div className="grid gap-4">
        {groups.length === 0 && <Panel><Empty>No drafts waiting.</Empty></Panel>}
        {groups.map((msgs) => {
          const first = msgs[0]!;
          return (
            <Panel
              key={first.companyId}
              title={<Link href={`/leads/${first.company.id}`} className="hover:underline">{first.company.name}</Link>}
              description={[
                first.company.domain,
                first.company.score ? `score ${first.company.score.total}` : null,
                first.contact ? `to ${first.contact.name ?? ""} <${first.contact.email ?? "no email"}>${first.contact.isRoleAddress ? " (role inbox)" : ""}` : "no contact",
              ].filter(Boolean).join(" · ")}
              actions={<span className="text-xs text-muted-foreground">drafted {fmtAgo(first.createdAt)}</span>}
            >
              <ol className="grid gap-3 lg:grid-cols-3">
                {msgs.map((m) => (
                  <li key={m.id} className="rounded-md border">
                    <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5">
                      <span className="text-xs font-medium">{LABEL[m.type]}</span>
                      <MessageStatusBadge status={m.status} />
                    </div>
                    <div className="px-3 py-2">
                      <div className="text-sm font-medium">{m.subject}</div>
                      <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap"><WithPlaceholders text={m.body} /></p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-6" title="Approved, waiting to send" description="Sent by the queue within the daily cap, with random spacing.">
        {approved.length === 0 ? <Empty>Nothing approved yet.</Empty> : (
          <ul className="divide-y">
            {approved.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <MessageStatusBadge status={m.status} />
                <Link href={`/leads/${m.company.id}`} className="font-medium hover:underline">{m.company.name}</Link>
                <span className="text-muted-foreground">{LABEL[m.type]}: {m.subject}</span>
                <span className="ml-auto text-xs text-muted-foreground">{m.scheduledAt ? `not before ${fmtDateTime(m.scheduledAt)}` : "next slot"}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
