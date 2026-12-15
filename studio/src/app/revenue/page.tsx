import Link from "next/link";
import { db } from "@/lib/db";
import { computeMetrics, recommendations } from "@/lib/metrics";
import { demoScope, keepDemo, type SP } from "@/lib/view";
import type { Company, Contract, OperatingExpense, Payment, ProductionProject, Report } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, fmtDate, PageHeader, Stat, Table, td, usd } from "@/components/ui";
import { Bars } from "@/components/charts";
import { ActionButton, Disclosure, RecordForm } from "@/components/client";
import { Markdown } from "@/components/markdown";
import { DemoScope } from "@/components/demo-scope";

export default async function RevenuePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const [m, companies, contracts, payments, production, expenses, reports] = await Promise.all([
    computeMetrics({ includeDemo: scope.include }), db.list<Company>("companies"), db.list<Contract>("contracts"), db.list<Payment>("payments"),
    db.list<ProductionProject>("production_projects"), db.list<OperatingExpense>("operating_expenses"), db.list<Report>("reports"),
  ]);
  const recs = recommendations(m);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const ks = keepDemo(contracts, scope.include).sort((a, b) => b.signedOn.localeCompare(a.signedOn));
  const pays = keepDemo(payments, scope.include);
  const prod = keepDemo(production, scope.include);
  const exps = keepDemo(expenses, scope.include).sort((a, b) => b.incurredOn.localeCompare(a.incurredOn));
  const latest = reports.filter((r) => r.kind === "revenue").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const realCos = companies.filter((c) => !c.demo).map((c) => ({ value: c.id, label: c.name }));
  const realKs = contracts.filter((k) => !k.demo);
  const industries = m.byIndustry.filter((i) => i.leads > 0);
  return (
    <>
      <PageHeader title="Revenue Analytics" sub="Revenue, margins and acquisition costs from recorded contracts, payments, production costs, operating expenses and metered API spend." actions={<ActionButton url="/api/agents/revenue" data={{ op: "start", wait: true }} tone="primary">Analyze performance</ActionButton>} />
      <DemoScope scope={scope} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Revenue collected" value={usd(m.revenueCollected)} tone={m.revenueCollected ? "pos" : undefined} />
        <Stat label="Recurring (MRR)" value={usd(m.mrr)} />
        <Stat label="Contracts" value={m.contractsSigned} sub={`avg ${usd(m.avgContractValue)}`} />
        <Stat label="Gross profit" value={usd(m.grossProfit)} sub="revenue − production − expenses − API" />
        <Stat label="Client acquisition cost" value={m.contractsSigned ? usd(m.clientAcquisitionCost, 2) : "—"} />
        <Stat label="API spend (all time)" value={usd(m.agentCostTotal, 2)} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Collected revenue by month"><Bars data={m.revenueByMonth.map((r) => ({ ...r, month: new Date(`${r.month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }) }))} xKey="month" yKey="revenue" label="Revenue" currency /></Card>
        <Card title="Revenue by industry">{industries.some((i) => i.revenue) ? <Bars data={industries.filter((i) => i.revenue).map((i) => ({ industry: i.industry, revenue: i.revenue }))} xKey="industry" yKey="revenue" label="Revenue" currency horizontal /> : <Empty>No revenue recorded yet.</Empty>}</Card>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Industry performance" dense>
          {industries.length ? (
            <Table head={["Industry", "Leads", "Avg score", "Qualified", "Won", "Revenue"]}>
              {industries.map((i) => <tr key={i.industry}><td className={td}>{i.industry}</td><td className={`${td} num`}>{i.leads}</td><td className={`${td} num`}>{i.avgScore}</td><td className={`${td} num`}>{i.qualified}</td><td className={`${td} num`}>{i.won}</td><td className={`${td} num`}>{usd(i.revenue)}</td></tr>)}
            </Table>
          ) : <div className="p-4"><Empty>No leads yet.</Empty></div>}
        </Card>
        <Card title="Recommendations">
          <ul className="list-disc space-y-1.5 pl-5 text-[13px]">{recs.map((r, i) => <li key={i}>{r}</li>)}</ul>
          {latest && <details className="mt-3 text-[13px]"><summary className="cursor-pointer text-blue-600">Latest revenue report ({fmtDate(latest.createdAt)})</summary><div className="mt-2"><Markdown text={latest.markdown} /></div></details>}
        </Card>
      </div>

      <Card title={`Contracts (${ks.length})`} className="mt-4" dense action={<Disclosure label="Record contract">
        <RecordForm url="/api/records/contracts" fields={[
          { name: "companyId", label: "Client", type: "select", required: true, options: realCos },
          { name: "title", label: "Title", required: true, placeholder: "Season 1 — 10 episodes" },
          { name: "valueUsd", label: "Contract value (USD)", type: "number", required: true },
          { name: "recurringMonthlyUsd", label: "Recurring per month (USD)", type: "number" },
          { name: "signedOn", label: "Signed on", type: "date", required: true },
        ]} />
      </Disclosure>}>
        {ks.length ? (
          <Table head={["Client", "Contract", "Value", "Recurring", "Paid", "Signed", "Status", ""]}>
            {ks.map((k) => {
              const paid = pays.filter((p) => p.contractId === k.id).reduce((s, p) => s + p.amountUsd, 0);
              const c = byId.get(k.companyId);
              return (
                <tr key={k.id}>
                  <td className={td}>{c ? <Link href={`/companies/${c.id}`} className="hover:text-blue-700">{c.name}</Link> : "—"} <DemoTag demo={k.demo} /></td>
                  <td className={td}>{k.title}</td>
                  <td className={`${td} num`}>{usd(k.valueUsd)}</td>
                  <td className={`${td} num`}>{k.recurringMonthlyUsd ? `${usd(k.recurringMonthlyUsd)}/mo` : "—"}</td>
                  <td className={`${td} num`}>{usd(paid)} <span className="text-[11.5px] text-muted">({k.valueUsd ? Math.round((paid / k.valueUsd) * 100) : 0}%)</span></td>
                  <td className={`${td} num`}>{k.signedOn}</td>
                  <td className={td}><Badge tone={k.status === "active" ? "green" : "slate"}>{k.status}</Badge></td>
                  <td className={td}>{k.status === "active" && !k.demo && <ActionButton url={`/api/records/contracts/${k.id}`} method="PATCH" data={{ status: "completed" }} className="!px-2 !py-0.5 !text-[12px]">Complete</ActionButton>}</td>
                </tr>
              );
            })}
          </Table>
        ) : <div className="p-4"><Empty>No contracts recorded.</Empty></div>}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title={`Payments (${pays.length})`} dense action={realKs.length ? <Disclosure label="Record payment">
          <RecordForm url="/api/records/payments" fields={[
            { name: "contractId", label: "Contract", type: "select", required: true, options: realKs.map((k) => ({ value: k.id, label: `${byId.get(k.companyId)?.name ?? ""} — ${k.title}` })) },
            { name: "amountUsd", label: "Amount (USD)", type: "number", required: true },
            { name: "receivedOn", label: "Received on", type: "date", required: true },
            { name: "note", label: "Note" },
          ]} />
        </Disclosure> : null}>
          {pays.length ? (
            <Table head={["Received", "Client", "Amount", "Note"]}>
              {pays.sort((a, b) => b.receivedOn.localeCompare(a.receivedOn)).map((p) => <tr key={p.id}><td className={`${td} num`}>{p.receivedOn}</td><td className={td}>{byId.get(p.companyId)?.name ?? "—"} <DemoTag demo={p.demo} /></td><td className={`${td} num`}>{usd(p.amountUsd)}</td><td className={td}>{p.note ?? ""}</td></tr>)}
            </Table>
          ) : <div className="p-4"><Empty>No payments recorded.</Empty></div>}
        </Card>
        <Card title={`Production projects (${prod.length})`} dense action={realKs.length ? <Disclosure label="Add production">
          <RecordForm url="/api/records/production_projects" fields={[
            { name: "contractId", label: "Contract", type: "select", required: true, options: realKs.map((k) => ({ value: k.id, label: `${byId.get(k.companyId)?.name ?? ""} — ${k.title}` })) },
            { name: "title", label: "Title", required: true }, { name: "episodes", label: "Episodes", type: "number", required: true, default: 10 },
            { name: "status", label: "Status", type: "select", required: true, options: ["planned", "in_production", "review", "delivered"].map((v) => ({ value: v, label: v.replace("_", " ") })) },
            { name: "dueOn", label: "Due", type: "date" }, { name: "costUsd", label: "Production cost (USD)", type: "number", required: true, help: "AI tools, editing, voice, music, revisions" },
          ]} />
        </Disclosure> : null}>
          {prod.length ? (
            <Table head={["Project", "Client", "Episodes", "Status", "Due", "Cost"]}>
              {prod.map((p) => <tr key={p.id}><td className={td}>{p.title} <DemoTag demo={p.demo} /></td><td className={td}>{byId.get(p.companyId)?.name ?? "—"}</td><td className={`${td} num`}>{p.episodes}</td><td className={td}><Badge>{p.status.replace("_", " ")}</Badge></td><td className={`${td} num`}>{p.dueOn ?? "—"}</td><td className={`${td} num`}>{usd(p.costUsd)}</td></tr>)}
            </Table>
          ) : <div className="p-4"><Empty>No production projects.</Empty></div>}
        </Card>
      </div>

      <Card title={`Operating expenses (${exps.length})`} className="mt-4" dense action={<Disclosure label="Add expense">
        <RecordForm url="/api/records/operating_expenses" fields={[
          { name: "category", label: "Category", type: "select", required: true, options: ["software", "ai_tools", "infrastructure", "contractor", "advertising", "other"].map((v) => ({ value: v, label: v.replace("_", " ") })) },
          { name: "description", label: "Description", required: true, placeholder: "OpenArt subscription" },
          { name: "amountUsd", label: "Amount (USD)", type: "number", required: true }, { name: "incurredOn", label: "Date", type: "date", required: true },
          { name: "recurring", label: "Recurring monthly", type: "checkbox" },
        ]} />
      </Disclosure>}>
        {exps.length ? (
          <Table head={["Date", "Category", "Description", "Amount", ""]}>
            {exps.map((e) => <tr key={e.id}><td className={`${td} num`}>{e.incurredOn}</td><td className={td}>{e.category.replace("_", " ")}</td><td className={td}>{e.description} {e.recurring && <Badge>monthly</Badge>} <DemoTag demo={e.demo} /></td><td className={`${td} num`}>{usd(e.amountUsd)}</td><td className={td}><ActionButton url={`/api/records/operating_expenses/${e.id}`} method="DELETE" tone="danger" confirm="Delete this expense?" className="!px-2 !py-0.5 !text-[12px]">Delete</ActionButton></td></tr>)}
          </Table>
        ) : <div className="p-4"><Empty>No expenses recorded. Metered API spend is tracked automatically.</Empty></div>}
      </Card>
    </>
  );
}
