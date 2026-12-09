"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, MapPin, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { get, set, setUI, useStore, type SavedRef } from "@/lib/store/store";
import { PIPELINE_STAGES } from "@/lib/types";
import { loadDetails } from "@/lib/agents/orchestrator";
import { formatUsd, priceOf } from "@/lib/pricing";
import { Dialog, DialogContent } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/input";
import { timeAgo } from "@/lib/utils";

export function PipelineDialog() {
  const open = useStore((s) => s.ui.pipelineOpen);
  const { refs, details, businesses, campaigns, notes } = useStore(useShallow((s) => ({ refs: s.refs, details: s.details, businesses: s.businesses, campaigns: s.campaigns, notes: s.notes })));
  const [campaign, setCampaign] = useState("");
  const [loading, setLoading] = useState(false);
  const list = Object.values(refs).filter((r) => !campaign || r.campaignIds.includes(campaign));
  const nameOf = (r: SavedRef) => r.label ?? details[r.placeId]?.name ?? businesses.find((b) => b.id === r.placeId)?.name;
  const unresolved = list.filter((r) => r.source === "google" && !nameOf(r));

  const resolve = async () => {
    setLoading(true);
    for (const r of unresolved) {
      try {
        await loadDetails({ id: r.placeId, source: "google", name: r.placeId, location: { lat: 0, lng: 0 }, types: [], websiteState: "not_requested", phoneState: "not_requested", status: "UNKNOWN", retrievedAt: "", method: "nearby", scanId: "pipeline" });
      } catch (e) {
        toast.error((e as Error).message);
        break;
      }
    }
    setLoading(false);
  };

  const move = (r: SavedRef, dir: 1 | -1) => {
    const i = PIPELINE_STAGES.findIndex((s) => s.id === r.stage);
    const next = PIPELINE_STAGES[Math.max(0, Math.min(PIPELINE_STAGES.length - 1, i + dir))].id;
    set((s) => ({ refs: { ...s.refs, [r.placeId]: { ...r, stage: next, updatedAt: new Date().toISOString(), ...(next === "contacted" ? { contactedAt: new Date().toISOString() } : {}) } } }));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => setUI({ pipelineOpen: o })}>
      <DialogContent title="Sales pipeline" description="Manual pipeline — you make every contact yourself. No automated calls or messages." wide className="max-w-[min(1400px,96vw)]" data-testid="pipeline-dialog">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-2.5">
          <NativeSelect value={campaign} onChange={(e) => setCampaign(e.target.value)} className="h-7 w-56 text-[12px]" aria-label="Filter by campaign">
            <option value="">All saved businesses ({Object.keys(refs).length})</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
          {unresolved.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => void resolve()} disabled={loading}>
              {loading && <Loader2 className="animate-spin" />} Load {unresolved.length} business name(s) from Google (~{formatUsd(unresolved.length * priceOf("details.enterprise"))})
            </Button>
          )}
          <span className="ml-auto text-[11px] text-muted">Google names aren&apos;t stored — only place IDs — so they&apos;re re-fetched when needed.</span>
        </div>
        <div className="scroll-thin grid auto-cols-[minmax(200px,1fr)] grid-flow-col gap-2 overflow-x-auto p-4">
          {PIPELINE_STAGES.map((stage) => {
            const items = list.filter((r) => r.stage === stage.id);
            return (
              <div key={stage.id} className="flex min-h-64 flex-col rounded-xl border border-line bg-panel-2" data-testid={`stage-${stage.id}`}>
                <div className="flex items-center justify-between border-b border-line px-2.5 py-2 text-[12px] font-semibold">
                  {stage.label}
                  <span className="tabular text-muted">{items.length}</span>
                </div>
                <div className="flex-1 space-y-1.5 p-1.5">
                  {items.map((r) => {
                    const name = nameOf(r);
                    const inSession = businesses.some((b) => b.id === r.placeId);
                    return (
                      <div key={r.placeId} className="group rounded-lg border border-line bg-panel p-2 text-[12px]" data-testid="pipeline-card">
                        <div className="flex items-start gap-1">
                          {r.favorite && <Star className="mt-0.5 size-3 shrink-0 fill-amber text-amber" />}
                          <span className="min-w-0 flex-1 truncate font-medium">{name ?? <span className="text-muted">Place {r.placeId.slice(0, 10)}…</span>}</span>
                          {r.source === "demo" && <Badge variant="demo">DEMO</Badge>}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-muted">
                          Updated {timeAgo(r.updatedAt)}
                          {r.contactedAt && ` · contacted ${timeAgo(r.contactedAt)}`}
                          {notes.some((n) => n.placeId === r.placeId) && ` · ${notes.filter((n) => n.placeId === r.placeId).length} note(s)`}
                        </div>
                        <div className="mt-1.5 flex items-center gap-0.5">
                          <Button size="icon-sm" variant="ghost" onClick={() => move(r, -1)} aria-label="Move to previous stage">
                            <ChevronLeft />
                          </Button>
                          <Button size="icon-sm" variant="ghost" onClick={() => move(r, 1)} aria-label="Move to next stage">
                            <ChevronRight />
                          </Button>
                          {inSession && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Show on map"
                              onClick={() => {
                                set({ selectedId: r.placeId, detailOpen: true });
                                setUI({ pipelineOpen: false, rightOpen: true, mobileTab: "results" });
                              }}
                            >
                              <MapPin />
                            </Button>
                          )}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="ml-auto opacity-0 group-hover:opacity-100"
                            aria-label="Remove from pipeline"
                            onClick={() => {
                              const next = { ...get().refs };
                              delete next[r.placeId];
                              set({ refs: next });
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
