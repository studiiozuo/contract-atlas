"use client";
import { Sparkles } from "lucide-react";
import { AssetReview } from "@/components/AssetReview";
import { FranchisePicker, FranchiseTitle, NoFranchises, useFranchiseSelection } from "@/components/FranchisePicker";
import { Btn, Card, ErrorNote, Loading, Page, StoryLink, Tag } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import type { FranchiseDetail } from "@/lib/types";

export default function Characters() {
  const { list, fid, select } = useFranchiseSelection();
  const fr = useApi<FranchiseDetail>(fid ? `/api/franchises/${fid}` : null);
  const d = fr.data;
  const brief = list.data?.items.find((f) => f.id === fid);

  return (
    <Page
      title="Character Lab"
      subtitle="Original designs built on public-domain characters. Each design avoids protected film/TV looks and carries a reference prompt plus a consistency sheet."
      actions={
        <>
          {list.data?.items.length ? <FranchisePicker items={list.data.items} fid={fid} select={select} /> : null}
          {d && <Btn icon={<Sparkles size={14} />} onClick={() => api.post(`/api/franchises/${d.id}/actions/characters`)} success="Character designs queued">Regenerate designs</Btn>}
        </>
      }
    >
      <ErrorNote error={list.error || fr.error} />
      {list.loading && !list.data ? <Loading /> : !list.data?.items.length ? <NoFranchises /> : !d ? <Loading /> : (
        <>
          <div className="mb-3 flex items-center gap-3 text-[13px]"><FranchiseTitle f={brief} /> <StoryLink id={d.story.id} title={`Source: ${d.story.title}`} /></div>
          {d.characters.length === 0 && <Card><p className="text-[13px] text-ink-2">No characters yet. Use “Regenerate designs”.</p></Card>}
          <div className="grid gap-3 xl:grid-cols-2">
            {d.characters.map((c) => {
              const cons = (typeof c.consistency === "object" && c.consistency ? c.consistency : {}) as Record<string, unknown>;
              const asset = d.assets.find((a) => a.character_id === c.id && a.kind === "character_design");
              return (
                <Card key={c.id} title={<span>{c.name} <span className="font-normal text-ink-3">· {c.role}</span></span>} actions={<Tag tone={c.approval_status === "approved" ? "radar" : c.approval_status === "rejected" ? "warn" : undefined}>{c.approval_status}</Tag>}>
                  <div className="grid gap-2 text-[12px] md:grid-cols-2">
                    <div><div className="text-ink-3">From the source</div>{c.source_basis}</div>
                    <div><div className="text-ink-3">Original elements</div>{c.original_elements}</div>
                  </div>
                  <div className="mt-2 text-[12px]"><div className="text-ink-3">Design brief</div>{c.design_brief}</div>
                  <div className="mt-2 grid gap-2 text-[12px] md:grid-cols-2">
                    {Object.entries(cons).filter(([k]) => k !== "do_not_use").map(([k, v]) => (
                      <div key={k}>
                        <div className="text-ink-3">{k.replaceAll("_", " ")}</div>
                        {Array.isArray(v) ? (
                          <span className="flex flex-wrap gap-1">{(v as string[]).map((x) => (
                            <span key={x} className="inline-flex items-center gap-1">{/^#[0-9a-f]{3,8}$/i.test(x) && <span className="h-2.5 w-2.5 rounded-sm border border-line" style={{ background: x }} />}{x}</span>
                          ))}</span>
                        ) : String(v)}
                      </div>
                    ))}
                  </div>
                  {Array.isArray(cons.do_not_use) && (
                    <p className="mt-2 text-[11px] text-[#ff9a9a]">Do not use: {(cons.do_not_use as string[]).join("; ")}</p>
                  )}
                  <div className="mt-3">
                    {asset ? <AssetReview a={asset} onChange={fr.reload} label="Turnaround sheet" /> : <p className="text-[11px] text-ink-3">No design asset.</p>}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
