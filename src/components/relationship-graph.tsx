"use client";
// Buyer → Solicitation → Prime contractor → Subcontractor/Supplier relationship graph (React Flow).
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

export interface GraphData {
  buyers: string[];
  solicitations: { id: string; title: string; buyer: string }[];
  primes: { name: string; solicitationIds: string[] }[];
  suppliers: { id: string; name: string; solicitationIds: string[]; verified: boolean }[];
}

const style = (border: string) => ({ background: "var(--panel)", color: "var(--text)", border: `1px solid ${border}`, borderRadius: 4, fontSize: 10, padding: 6, width: 170 });

export function RelationshipGraph({ data }: { data: GraphData }) {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const col = (i: number) => i * 230;
  data.buyers.forEach((b, i) => nodes.push({ id: `b:${b}`, position: { x: col(0), y: i * 70 }, data: { label: `🏛 ${b}` }, style: style("var(--series-1)") }));
  data.solicitations.forEach((s, i) => {
    nodes.push({ id: `s:${s.id}`, position: { x: col(1), y: i * 70 }, data: { label: `📄 ${s.title.slice(0, 60)}` }, style: style("var(--border)") });
    edges.push({ id: `e-b-${s.id}`, source: `b:${s.buyer}`, target: `s:${s.id}` });
  });
  data.primes.forEach((p, i) => {
    nodes.push({ id: `p:${p.name}`, position: { x: col(2), y: i * 70 }, data: { label: `🏢 ${p.name} (historical prime)` }, style: style("var(--series-2)") });
    p.solicitationIds.forEach((sid) => edges.push({ id: `e-p-${p.name}-${sid}`, source: `s:${sid}`, target: `p:${p.name}`, animated: false, style: { strokeDasharray: "4 3" } }));
  });
  data.suppliers.forEach((s, i) => {
    nodes.push({ id: `x:${s.id}`, position: { x: col(3), y: i * 70 }, data: { label: `🏭 ${s.name}${s.verified ? " ✓" : ""}` }, style: style(s.verified ? "var(--pos)" : "var(--warn)") });
    s.solicitationIds.forEach((sid) => edges.push({ id: `e-x-${s.id}-${sid}`, source: data.primes.some((p) => p.solicitationIds.includes(sid)) ? `p:${data.primes.find((p) => p.solicitationIds.includes(sid))!.name}` : `s:${sid}`, target: `x:${s.id}` }));
  });
  return (
    <div style={{ height: 420 }} className="rounded border border-line">
      <ReactFlow nodes={nodes} edges={edges} fitView proOptions={{ hideAttribution: true }} nodesConnectable={false}>
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
