import Link from "next/link";
import { db } from "@/lib/db";
import { demoScope, keepDemo, one, type SP } from "@/lib/view";
import type { Company, Contact, Suppression } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, Ext, Notice, PageHeader, Stat, Table, td } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

export default async function ContactsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const q = one(sp.q).toLowerCase();
  const role = one(sp.role);
  const [contacts, companies, suppression] = await Promise.all([db.list<Contact>("contacts"), db.list<Company>("companies"), db.list<Suppression>("suppression_list")]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const suppressed = new Set(suppression.map((s) => s.value));
  const all = keepDemo(contacts, scope.include);
  const rows = all.filter((x) => (!q || `${x.name} ${x.title} ${byId.get(x.companyId)?.name ?? ""}`.toLowerCase().includes(q)) && (!role || x.roleCategory === role));
  return (
    <>
      <PageHeader title="Decision-Maker Database" sub="Founders, executives, marketing and creative leads identified on company-published pages. Email addresses appear only where the company publishes them; none are guessed or constructed." />
      <DemoScope scope={scope} />
      <Notice tone="slate">Contact data is personal information: only business-role contacts from public company pages are stored, and any contact can be deleted. Suppressed addresses are never contacted.</Notice>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Contacts" value={all.length} />
        <Stat label="Verified" value={all.filter((x) => x.verification === "verified").length} tone="pos" />
        <Stat label="With published email" value={all.filter((x) => x.email).length} />
        <Stat label="Suppressed" value={all.filter((x) => x.email && suppressed.has(x.email)).length} tone="neg" />
      </div>
      <form className="mb-3 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, title, company" className="min-w-0 flex-1 rounded-lg border border-line px-2.5 py-1.5" />
        <select name="role" defaultValue={role} className="rounded-lg border border-line bg-white px-2 py-1.5 text-[13px]" aria-label="Role">
          <option value="">All roles</option>
          {["executive", "marketing", "creative", "music", "agency", "other"].map((r) => <option key={r}>{r}</option>)}
        </select>
        <button className="rounded-lg bg-slate-900 px-3 py-1.5 text-[13px] text-white">Filter</button>
      </form>
      <Card dense title={`${rows.length} contacts`}>
        {rows.length ? (
          <Table head={["Name", "Title", "Company", "Email", "Profile", "Status", ""]}>
            {rows.map((x) => {
              const c = byId.get(x.companyId);
              return (
                <tr key={x.id}>
                  <td className={`${td} font-medium`}>{x.name} <DemoTag demo={x.demo} /></td>
                  <td className={td}>{x.title}{x.roleCategory && <div className="text-[11.5px] text-muted">{x.roleCategory}</div>}</td>
                  <td className={td}>{c ? <Link href={`/companies/${c.id}`} className="hover:text-blue-700">{c.name}</Link> : "—"}</td>
                  <td className={td}>{x.email ? <>{x.email} {suppressed.has(x.email) && <Badge tone="red">suppressed</Badge>}{x.emailSource && <div className="text-[11.5px]"><Ext href={x.emailSource}>where it is published</Ext></div>}</> : <span className="text-muted">Not published</span>}</td>
                  <td className={td}>{x.profileUrl ? <Ext href={x.profileUrl}>profile</Ext> : "—"}</td>
                  <td className={td}><Badge tone={x.verification === "verified" ? "green" : "orange"}>{x.verification}</Badge></td>
                  <td className={td}><ActionButton url={`/api/records/contacts/${x.id}`} method="DELETE" tone="danger" confirm={`Delete ${x.name}?`} className="!px-2 !py-0.5 !text-[12px]">Delete</ActionButton></td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <div className="p-4"><Empty>No decision-makers yet. Run “Research decision-makers” on a company.</Empty></div>
        )}
      </Card>
    </>
  );
}
