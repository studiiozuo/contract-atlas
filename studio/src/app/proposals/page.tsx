import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { demoScope, keepDemo, one, type SP } from "@/lib/view";
import type { Company, Proposal } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, fmtDate, PageHeader, Stat, Table, td, usd } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

const STATUS_TONE = { draft: "amber", approved: "blue", sent: "violet", accepted: "green", rejected: "slate" } as const;

export default async function ProposalsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const status = one(sp.status);
  const [proposals, companies, settings] = await Promise.all([db.list<Proposal>("proposals"), db.list<Company>("companies"), getSettings()]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const all = keepDemo(proposals, scope.include);
  const rows = all.filter((p) => !status || p.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sum = (xs: Proposal[], k: "priceUsd" | "grossProfitUsd") => xs.reduce((s, p) => s + p[k], 0);
  return (
    <>
      <PageHeader title="Proposal Generator" sub="Priced proposals built from your packages, the prospect's research and matched portfolio. Every proposal is a draft until you review and approve it; nothing is sent automatically." actions={<ActionButton url="/api/agents/proposal" data={{ op: "start" }} tone="primary">Generate for top prospects</ActionButton>} />
      <DemoScope scope={scope} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Awaiting review" value={all.filter((p) => p.status === "draft").length} tone="warn" href="?status=draft" />
        <Stat label="Approved / sent" value={`${all.filter((p) => p.status === "approved").length} / ${all.filter((p) => p.status === "sent").length}`} />
        <Stat label="Accepted" value={all.filter((p) => p.status === "accepted").length} tone="pos" href="?status=accepted" />
        <Stat label="Open value (est.)" value={usd(sum(all.filter((p) => ["draft", "approved", "sent"].includes(p.status)), "priceUsd"))} sub={`est. gross profit ${usd(sum(all.filter((p) => ["draft", "approved", "sent"].includes(p.status)), "grossProfitUsd"))}`} />
      </div>
      <Card title="Packages" className="mb-4" action={<Link href="/settings#packages" className="text-[12.5px] text-blue-600">Edit packages</Link>}>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {settings.packages.map((p) => (
            <div key={p.id} className="rounded-lg border border-line p-2.5 text-[12.5px]">
              <div className="font-semibold">{p.name}</div>
              <div className="num text-[16px] font-semibold">{usd(p.priceUsd)}{p.priceIsFloor ? "+" : ""}</div>
              <div className="text-muted">{p.episodes} × {p.episodeSeconds}s · est. cost {usd(p.estCostUsd)}</div>
            </div>
          ))}
        </div>
      </Card>
      <div className="mb-3 flex flex-wrap gap-1.5 text-[13px]">
        {["", "draft", "approved", "sent", "accepted", "rejected"].map((s) => (
          <Link key={s} href={s ? `?status=${s}` : "?"} className={`rounded-lg border px-2.5 py-1 ${status === s ? "border-blue-300 bg-blue-50 text-blue-700" : "border-line bg-white"}`}>{s || "All"}</Link>
        ))}
      </div>
      <Card dense title={`${rows.length} proposals`}>
        {rows.length ? (
          <Table head={["Proposal", "Company", "Package", "Price", "Est. cost", "Gross profit", "Status", "Created", ""]}>
            {rows.map((p) => {
              const c = byId.get(p.companyId);
              return (
                <tr key={p.id}>
                  <td className={td}><Link href={`/proposals/${p.id}`} className="font-medium hover:text-blue-700">{p.title}</Link> <DemoTag demo={p.demo} /></td>
                  <td className={td}>{c ? <Link href={`/companies/${c.id}`} className="hover:underline">{c.name}</Link> : "—"}</td>
                  <td className={td}>{settings.packages.find((x) => x.id === p.packageId)?.name ?? p.packageId}</td>
                  <td className={`${td} num`}>{usd(p.priceUsd)}</td>
                  <td className={`${td} num`}>{usd(p.estCostUsd)}</td>
                  <td className={`${td} num`}>{usd(p.grossProfitUsd)} <span className="text-[11.5px] text-muted">({p.marginPct}%)</span></td>
                  <td className={td}><Badge tone={STATUS_TONE[p.status]}>{p.status}</Badge></td>
                  <td className={`${td} num text-[12px]`}>{fmtDate(p.createdAt)}</td>
                  <td className={td}><a href={`/api/proposals/${p.id}/pdf`} className="text-[12.5px] text-blue-600 hover:underline">PDF</a></td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <div className="p-4"><Empty>No proposals yet. Generate one from a company profile.</Empty></div>
        )}
      </Card>
    </>
  );
}
