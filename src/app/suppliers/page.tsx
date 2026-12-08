import { db } from "@/lib/db";
import type { AwardRecord, Opportunity, Supplier } from "@/lib/types";
import { matchSuppliers } from "@/lib/agents/handlers/analysis";
import { Card, PageHeader, SampleBanner } from "@/components/ui";
import { SupplierManager } from "@/components/supplier-manager";
import { RelationshipGraph, type GraphData } from "@/components/relationship-graph";

export const dynamic = "force-dynamic";

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ focus?: string }> }) {
  const { focus } = await searchParams;
  const [suppliers, opps, awards] = await Promise.all([db.list<Supplier>("suppliers"), db.list<Opportunity>("opportunities"), db.list<AwardRecord>("awards")]);
  const active = opps.filter((o) => o.pipelineStage && !["Discovered", "Lost", "Completed"].includes(o.pipelineStage)).slice(0, 12);
  const graph: GraphData = {
    buyers: [...new Set(active.map((o) => o.buyer))],
    solicitations: active.map((o) => ({ id: o.id, title: o.title, buyer: o.buyer })),
    primes: [],
    suppliers: [],
  };
  // Historical primes in the same NAICS (from USAspending) are potential teaming partners, not confirmed relationships.
  for (const o of active) {
    const top = awards.filter((a) => o.naics && a.naics === o.naics).sort((a, b) => b.amount - a.amount)[0];
    if (top) {
      const p = graph.primes.find((x) => x.name === top.recipient);
      if (p) p.solicitationIds.push(o.id);
      else graph.primes.push({ name: top.recipient, solicitationIds: [o.id] });
    }
    for (const m of matchSuppliers(o, suppliers).slice(0, 2)) {
      const s = graph.suppliers.find((x) => x.id === m.supplier.id);
      if (s) s.solicitationIds.push(o.id);
      else graph.suppliers.push({ id: m.supplier.id, name: m.supplier.name, solicitationIds: [o.id], verified: m.supplier.verification === "verified" });
    }
  }
  return (
    <div className="space-y-3">
      <PageHeader title="Supplier Network" sub="Fulfillment partners, quotations and communications. Suppliers found by research start unverified." />
      <SampleBanner show={suppliers.some((s) => s.isSample)} />
      <Card title="Relationship graph: buyer → solicitation → historical prime → supplier (pipeline items)">
        {active.length ? <RelationshipGraph data={graph} /> : <p className="text-xs text-muted">Add opportunities to the pipeline to see relationships.</p>}
        <p className="mt-1 text-[10.5px] text-muted">Dashed edges link a solicitation to the largest historical award recipient in its NAICS (a possible prime/teaming partner, not a confirmed relationship). Supplier edges are capability matches. Verify limitations on subcontracting before relying on any partner.</p>
      </Card>
      <SupplierManager suppliers={suppliers} opportunities={opps.filter((o) => o.status !== "closed").map((o) => ({ id: o.id, title: o.title }))} focus={focus} />
    </div>
  );
}
