"use client";
import Link from "next/link";
import { AssetReview } from "@/components/AssetReview";
import { Btn, Card, ErrorNote, Loading, Page, StoryLink, Tag } from "@/components/ui";
import { api, timeAgo, useApi } from "@/lib/api";
import type { Asset, EpisodeBrief } from "@/lib/types";

type Lane = EpisodeBrief & { franchise: string; franchise_id: number; season: number; season_id: number };
type Approval = { id: number; target_type: string; target_id: number; gate: string; decision: string; reason: string | null; by: string; at: string; label: string | null };
type Resp = { lanes: Record<string, Lane[]>; review_queue: (Asset & { franchise: string })[]; pending_approvals: Approval[]; integrations: Record<string, string> };

const LANES = ["outline", "scripted", "prompted", "production_approved", "in_production", "rendered", "qc_passed", "distribution_approved", "rejected"];

export default function Production() {
  const { data, error, loading, reload } = useApi<Resp>("/api/production");
  return (
    <Page title="Production Queue" subtitle="Episode pipeline from outline to distribution approval, the visual review queue, and pending human approvals.">
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data && (
        <div className="grid gap-3">
          <Card title={`Pending approvals (${data.pending_approvals.length})`}>
            {data.pending_approvals.length === 0 ? <p className="text-[13px] text-ink-2">Nothing waiting.</p> : (
              <ul className="space-y-2">
                {data.pending_approvals.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-[13px]">
                    <span>
                      <Tag tone="warn">{a.gate}</Tag>{" "}
                      {a.target_type === "story" ? <StoryLink id={a.target_id} title={a.label ?? `Story #${a.target_id}`} /> : <b>{a.label ?? `${a.target_type} #${a.target_id}`}</b>}
                      <span className="ml-2 text-[11px] text-ink-3">{a.reason} · {timeAgo(a.at)} · by {a.by}</span>
                    </span>
                    {a.target_type === "season" ? (
                      <Btn size="sm" variant="primary" onClick={async () => { await api.post(`/api/seasons/${a.target_id}/production-approval`, { reason: "Approved from Production Queue" }); reload(); }} success="Season approved for production">Approve production</Btn>
                    ) : a.target_type === "story" ? (
                      <Link href={`/story/${a.target_id}`} className="text-[12px] text-radar">Review →</Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="overflow-x-auto">
            <div className="flex min-w-max gap-2">
              {LANES.map((l) => (
                <div key={l} className="w-56 shrink-0 rounded-xl border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2 text-[12px]">
                    <span className="font-medium">{l.replaceAll("_", " ")}</span>
                    <span className="tabular text-ink-2">{data.lanes[l]?.length ?? 0}</span>
                  </div>
                  <div className="max-h-[420px] space-y-1.5 overflow-y-auto p-2">
                    {(data.lanes[l] ?? []).map((e) => (
                      <Link key={e.id} href={`/episode/${e.id}`} className="block rounded-md border border-line bg-bg px-2 py-1.5 text-[12px] hover:border-radar/50">
                        <div className="truncate font-medium">E{e.number} {e.title}</div>
                        <div className="truncate text-[11px] text-ink-3">{e.franchise} · S{e.season}</div>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1fr_340px]">
            <Card title={`Visual review queue (${data.review_queue.length})`}>
              {data.review_queue.length === 0 ? <p className="text-[13px] text-ink-2">No assets waiting for review.</p> : (
                <div className="grid gap-2 lg:grid-cols-2">
                  {data.review_queue.slice(0, 40).map((a) => <AssetReview key={a.id} a={a} onChange={reload} label={`${a.franchise} · ${a.kind} · ${a.notes?.split("\n")[0] ?? ""}`} />)}
                </div>
              )}
            </Card>
            <Card title="Generation integrations">
              <ul className="space-y-2 text-[12px]">
                {Object.entries(data.integrations).map(([k, v]) => <li key={k}><b>{k}</b><div className="text-ink-2">{v}</div></li>)}
              </ul>
              <p className="mt-3 text-[11px] text-ink-3">This app never starts paid generation. Copy prompts or export the package, render in your tool, paste the result URL into the review card, and approve.</p>
            </Card>
          </div>
        </div>
      )}
    </Page>
  );
}
