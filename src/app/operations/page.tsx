import { db } from "@/lib/db";
import type { ActiveContract, Opportunity } from "@/lib/types";
import { PageHeader, SampleBanner, Stat } from "@/components/ui";
import { ContractsManager } from "@/components/contracts-manager";
import { money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Operations() {
  const [contracts, opps] = await Promise.all([db.list<ActiveContract>("contracts"), db.list<Opportunity>("opportunities")]);
  const real = contracts.filter((c) => !c.isSample);
  const invoiced = real.flatMap((c) => c.invoices).reduce((a, i) => a + i.amount, 0);
  const collected = real.flatMap((c) => c.invoices).reduce((a, i) => a + (i.paidAt ? i.paidAmount ?? i.amount : 0), 0);
  const overdue = real.flatMap((c) => c.invoices).filter((i) => !i.paidAt && new Date(i.dueAt) < new Date()).reduce((a, i) => a + i.amount, 0);
  const costs = real.reduce((a, c) => a + c.costsIncurred, 0);
  return (
    <div className="space-y-3">
      <PageHeader title="Contract Operations" sub="Awarded contracts: deliverables, milestones, invoices and payments. Revenue counts as collected only when a payment is recorded." />
      <SampleBanner show={contracts.some((c) => c.isSample)} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <Stat label="Awarded value" value={money(real.reduce((a, c) => a + c.awardedValue, 0), true)} />
        <Stat label="Invoiced" value={money(invoiced, true)} />
        <Stat label="Collected" value={money(collected, true)} tone="pos" />
        <Stat label="Overdue receivables" value={money(overdue, true)} tone={overdue ? "neg" : undefined} />
        <Stat label="Realized profit" value={money(collected - costs, true)} tone={collected - costs >= 0 ? "pos" : "neg"} sub="collected − costs" />
      </div>
      <ContractsManager contracts={contracts} opportunities={opps.filter((o) => o.pipelineStage && ["Negotiation", "Awarded", "Evaluation", "Submitted"].includes(o.pipelineStage)).map((o) => ({ id: o.id, title: o.title, buyer: o.buyer }))} />
    </div>
  );
}
