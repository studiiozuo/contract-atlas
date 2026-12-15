import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { emailConfigured } from "@/lib/integrations/email";
import { demoScope, keepDemo, one, type SP } from "@/lib/view";
import type { Company, Contact, OutreachMessage, Suppression } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, fmtDate, fmtTime, Notice, PageHeader, Stat, Table, td } from "@/components/ui";
import { ActionButton, Disclosure, RecordForm } from "@/components/client";
import { OutreachEditor } from "@/components/outreach-editor";
import { DemoScope } from "@/components/demo-scope";

const TONE = { draft: "amber", approved: "blue", sent: "green", rejected: "slate", blocked: "red" } as const;

export default async function OutreachPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const status = one(sp.status) || "pending";
  const companyId = one(sp.company);
  const [messages, companies, contacts, suppression, settings] = await Promise.all([
    db.list<OutreachMessage>("outreach_messages"), db.list<Company>("companies"), db.list<Contact>("contacts"), db.list<Suppression>("suppression_list"), getSettings(),
  ]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const all = keepDemo(messages, scope.include);
  const rows = all
    .filter((m) => !companyId || m.companyId === companyId)
    .filter((m) => (status === "pending" ? m.status === "draft" || m.status === "approved" || m.status === "blocked" : status === "all" ? true : m.status === status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const groups = new Map<string, OutreachMessage[]>();
  for (const m of rows) groups.set(m.companyId, [...(groups.get(m.companyId) ?? []), m]);
  const setupMissing = [!settings.postalAddress && "postal address", !settings.senderEmail && "sender email", !settings.senderName && "sender name"].filter(Boolean);
  const canSend = emailConfigured();
  const halted = (c?: Company) => (c && (c.stage === "responded" || c.stage === "closed_lost" || c.stage === "meeting_booked") ? `Outreach halted: company is “${c.stage.replace("_", " ")}”. Reply personally instead.` : undefined);

  return (
    <>
      <PageHeader title="Outreach Approval Center" sub="Every message is drafted in three versions (short introduction, creative pitch, executive proposal) and must pass compliance checks and your approval before it can be sent. Nothing is sent automatically." actions={<ActionButton url="/api/agents/outreach" data={{ op: "start" }} tone="primary">Draft for qualified leads</ActionButton>} />
      <DemoScope scope={scope} />
      {setupMissing.length > 0 && <Notice tone="red">Commercial email requires your {setupMissing.join(", ")}. Add them in <Link href="/settings" className="underline">Settings</Link> — email drafts fail compliance until then.</Notice>}
      {!canSend && <Notice tone="slate">RESEND_API_KEY not set: approved emails can be copied and sent from your own mailbox, then marked as sent. LinkedIn, contact-form and social messages are always sent manually by you — the app never automates those platforms.</Notice>}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Awaiting approval" value={all.filter((m) => m.status === "draft").length} tone="warn" href="?status=draft" />
        <Stat label="Blocked by checks" value={all.filter((m) => m.status === "blocked").length} tone="neg" href="?status=blocked" />
        <Stat label="Approved, not sent" value={all.filter((m) => m.status === "approved").length} href="?status=approved" />
        <Stat label="Sent" value={all.filter((m) => m.status === "sent").length} tone="pos" href="?status=sent" />
        <Stat label="Suppressed addresses" value={suppression.length} href="#suppression" />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5 text-[13px]">
        {[["pending", "Needs action"], ["draft", "Drafts"], ["blocked", "Blocked"], ["approved", "Approved"], ["sent", "Sent"], ["rejected", "Rejected"], ["all", "All"]].map(([k, l]) => (
          <Link key={k} href={`?status=${k}${companyId ? `&company=${companyId}` : ""}`} className={`rounded-lg border px-2.5 py-1 ${status === k ? "border-blue-300 bg-blue-50 text-blue-700" : "border-line bg-white"}`}>{l}</Link>
        ))}
        {companyId && <Link href={`?status=${status}`} className="px-2 py-1 underline">All companies</Link>}
      </div>

      {groups.size ? (
        <div className="space-y-4">
          {[...groups.entries()].map(([cid, ms]) => {
            const c = byId.get(cid);
            return (
              <Card key={cid} title={<span>{c ? <Link href={`/companies/${cid}`} className="hover:text-blue-700">{c.name}</Link> : "Unknown company"} <DemoTag demo={c?.demo} /></span>} action={c && <span className="text-[12px] text-muted">score {c.score ?? "—"} · {c.stage.replace("_", " ")}</span>}>
                <div className="space-y-5">
                  {ms.map((m) => {
                    const contact = contacts.find((x) => x.id === m.contactId);
                    return (
                      <div key={m.id} className="border-t border-line pt-4 first:border-0 first:pt-0">
                        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12.5px]">
                          <Badge tone={TONE[m.status]}>{m.status}</Badge>
                          <Badge>{m.channel.replace("_", " ")}</Badge>
                          <Badge tone="violet">{m.variant === "short" ? "Short introduction" : m.variant === "creative" ? "Creative pitch" : "Executive proposal"}</Badge>
                          <span className="text-muted">{contact ? `to ${contact.name}, ${contact.title}` : "no named contact"} · drafted by {m.generatedBy} · {fmtTime(m.createdAt)}</span>
                          {m.sentAt && <span className="text-emerald-700">sent {fmtTime(m.sentAt)}{m.provider ? ` via ${m.provider}` : ""}</span>}
                        </div>
                        {m.blockedReason && <p className="mb-2 text-[12px] text-red-700">{m.blockedReason}</p>}
                        <OutreachEditor m={m} canSendEmail={canSend} locked={m.demo ? "Demonstration message — cannot be approved or sent." : m.status === "draft" || m.status === "approved" ? halted(c) : undefined} />
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Empty>Nothing here. Draft outreach from a company profile, or let the Outreach agent draft for qualified leads with a verified contact route.</Empty>
      )}

      <Card title={`Suppression list (${suppression.length})`} className="mt-6" dense>
        <div id="suppression" className="p-4 pb-2">
          <p className="mb-3 text-[12.5px] text-muted">Addresses and domains here are never contacted. Unsubscribes, declines and bounces are added automatically.</p>
          <Disclosure label="Add to suppression list">
            <RecordForm url="/api/records/suppression_list" fields={[
              { name: "value", label: "Email or domain", required: true },
              { name: "kind", label: "Type", type: "select", required: true, options: [{ value: "email", label: "Email address" }, { value: "domain", label: "Whole domain" }] },
              { name: "reason", label: "Reason", type: "select", required: true, options: ["manual", "do_not_contact", "unsubscribed", "declined", "bounced"].map((v) => ({ value: v, label: v.replace(/_/g, " ") })) },
            ]} />
          </Disclosure>
        </div>
        {suppression.length ? (
          <Table head={["Value", "Type", "Reason", "Added", ""]}>
            {suppression.sort((a, b) => b.addedAt.localeCompare(a.addedAt)).map((s) => (
              <tr key={s.id}>
                <td className={td}>{s.value}</td>
                <td className={td}>{s.kind}</td>
                <td className={td}><Badge tone={s.reason === "unsubscribed" ? "red" : "slate"}>{s.reason.replace(/_/g, " ")}</Badge></td>
                <td className={`${td} num`}>{fmtDate(s.addedAt)}</td>
                <td className={td}>{s.reason !== "unsubscribed" && <ActionButton url={`/api/records/suppression_list/${encodeURIComponent(s.id)}`} method="DELETE" tone="danger" confirm={`Remove ${s.value} from the suppression list?`} className="!px-2 !py-0.5 !text-[12px]">Remove</ActionButton>}</td>
              </tr>
            ))}
          </Table>
        ) : null}
      </Card>
    </>
  );
}
