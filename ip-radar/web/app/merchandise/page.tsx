"use client";
import { ShoppingBag } from "lucide-react";
import { FranchisePicker, FranchiseTitle, NoFranchises, useFranchiseSelection } from "@/components/FranchisePicker";
import { Btn, Card, ErrorNote, Loading, Page, Table, Tag } from "@/components/ui";
import { api, fmtMoney, useApi } from "@/lib/api";
import type { FranchiseDetail } from "@/lib/types";

type Merch = { name: string; category: string; description: string; based_on_original_asset: string; est_unit_cost_usd: number; est_retail_usd: number; risk_note: string };

export default function Merchandise() {
  const { list, fid, select } = useFranchiseSelection();
  const fr = useApi<FranchiseDetail>(fid ? `/api/franchises/${fid}` : null);
  const d = fr.data;
  const items = (d?.merchandise ?? []) as unknown as Merch[];
  const dist = (d?.distribution ?? null) as null | { platforms?: { platform: string; format: string; cadence: string; hook_strategy: string; notes: string }[]; launch_sequence?: string[] };

  return (
    <Page
      title="Merchandise Lab"
      subtitle="Merchandise concepts built only on the franchise's original, ownable assets: new character designs, names and logo. Costs are planning estimates, not quotes."
      actions={
        <>
          {list.data?.items.length ? <FranchisePicker items={list.data.items} fid={fid} select={select} /> : null}
          {d && <Btn icon={<ShoppingBag size={14} />} onClick={() => api.post(`/api/franchises/${d.id}/actions/merchandise`)} success="Merchandise concepts queued">Generate concepts</Btn>}
        </>
      }
    >
      <ErrorNote error={list.error || fr.error} />
      {list.loading && !list.data ? <Loading /> : !list.data?.items.length ? <NoFranchises /> : !d ? <Loading /> : (
        <div className="grid gap-3">
          <div className="text-[13px]"><FranchiseTitle f={list.data.items.find((f) => f.id === fid)} /></div>
          <Card title={`Concepts (${items.length})`} pad={false}>
            {items.length === 0 ? <p className="p-4 text-[13px] text-ink-2">No concepts yet.</p> : (
              <Table>
                <thead><tr><th>Concept</th><th>Category</th><th>Built on</th><th className="text-right">Est. unit cost</th><th className="text-right">Est. retail</th><th className="text-right">Gross margin</th><th>Risk</th></tr></thead>
                <tbody>
                  {items.map((m, i) => {
                    const margin = m.est_retail_usd ? (m.est_retail_usd - m.est_unit_cost_usd) / m.est_retail_usd : 0;
                    return (
                      <tr key={i}>
                        <td className="max-w-[320px]"><div className="font-medium">{m.name}</div><div className="text-[11px] text-ink-3">{m.description}</div></td>
                        <td><Tag>{m.category}</Tag></td>
                        <td className="text-[12px] text-ink-2">{m.based_on_original_asset}</td>
                        <td className="tabular text-right">{fmtMoney(m.est_unit_cost_usd, 2)}</td>
                        <td className="tabular text-right">{fmtMoney(m.est_retail_usd, 2)}</td>
                        <td className="tabular text-right">{(margin * 100).toFixed(0)}%</td>
                        <td className="max-w-[240px] text-[11px] text-warn">{m.risk_note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
          <div className="grid gap-3 xl:grid-cols-2">
            <Card title="Distribution plan">
              {!dist?.platforms?.length ? <p className="text-[13px] text-ink-2">Generated with the franchise bible.</p> : (
                <div className="space-y-2 text-[12px]">
                  {dist.platforms.map((p) => (
                    <div key={p.platform} className="rounded border border-line bg-bg p-2">
                      <div className="font-medium">{p.platform} <span className="font-normal text-ink-3">· {p.format} · {p.cadence}</span></div>
                      <div className="text-ink-2">{p.hook_strategy}</div>
                      {p.notes && <div className="text-ink-3">{p.notes}</div>}
                    </div>
                  ))}
                  {dist.launch_sequence && <ol className="list-decimal pl-5 text-ink-2">{dist.launch_sequence.map((x, i) => <li key={i}>{x}</li>)}</ol>}
                  <p className="text-[11px] text-ink-3">Publishing always needs your distribution approval; nothing is posted automatically.</p>
                </div>
              )}
            </Card>
            <Card title="Before you sell anything">
              <ul className="list-disc space-y-1 pl-5 text-[12px] text-ink-2">
                <li>Search the franchise name and character names in the USPTO trademark database (tmsearch.uspto.gov). Public-domain characters can still be trademarked brands.</li>
                <li>Use only your original designs, never imagery from film/TV adaptations (e.g. studio monster make-up, film costumes).</li>
                <li>Unit costs and retail prices above are planning estimates; get supplier quotes.</li>
                <li>Merchandise revenue in Revenue Forecasts is speculative until you have orders.</li>
              </ul>
            </Card>
          </div>
        </div>
      )}
    </Page>
  );
}
