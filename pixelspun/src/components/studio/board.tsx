"use client";
import Link from "next/link";
import { useState } from "react";
import { Film, FileVideo } from "lucide-react";
import { Ago } from "./ago";
import { Badge, cn } from "../ui";

export interface BoardCard {
  kind: "source" | "clip"; id: string; href: string; title: string; campaign: string; stage: string;
  viral_score: number | null; quality_score: number | null; agent: string | null; updated_at: string; detail: string; tone: "ok" | "warn" | "err" | "info";
}
const STAGES: [string, string][] = [
  ["source_imported", "Source imported"], ["transcribing", "Transcribing"], ["candidates", "Candidates"], ["editing", "Editing"],
  ["rendering", "Rendering"], ["quality_review", "Quality review"], ["awaiting_approval", "Awaiting approval"], ["ready_to_publish", "Ready to publish"],
  ["published", "Published"], ["submitted", "Submitted"], ["approved", "Approved"], ["paid", "Paid"],
];
const AGENT: Record<string, string> = { content_researcher: "Iris", viral_strategist: "Vee", video_editor: "Cut", creative_director: "Hue", quality_inspector: "Qin", distribution_manager: "Dax", rewards_manager: "Ruby" };

function Card({ c }: { c: BoardCard }) {
  return (
    <Link href={c.href} className="block rounded-lg border border-line bg-panel-2 p-2.5 text-xs transition hover:border-accent-2/60">
      <div className="flex items-start gap-1.5">
        {c.kind === "source" ? <FileVideo size={13} className="mt-0.5 shrink-0 text-accent-2" aria-label="Source" /> : <Film size={13} className="mt-0.5 shrink-0 text-accent" aria-label="Clip" />}
        <span className="line-clamp-2 font-medium text-fg">{c.title}</span>
      </div>
      <div className="mt-1 truncate text-muted">{c.campaign}</div>
      {c.detail && <div className={cn("mt-1 line-clamp-2", c.tone === "err" ? "text-err" : c.tone === "warn" ? "text-warn" : c.tone === "ok" ? "text-accent" : "text-muted")}>{c.detail}</div>}
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        {c.viral_score !== null && <Badge tone="violet" className="num">viral {Math.round(c.viral_score)}</Badge>}
        {c.quality_score !== null && <Badge tone={c.quality_score >= 80 ? "green" : "yellow"} className="num">QA {Math.round(c.quality_score)}</Badge>}
        {c.agent && <Badge tone="gray">{AGENT[c.agent] ?? c.agent}</Badge>}
        <span className="num ml-auto text-[10px] text-muted"><Ago iso={c.updated_at} /></span>
      </div>
    </Link>
  );
}

export function Board({ cards }: { cards: BoardCard[] }) {
  const [showRejected, setShowRejected] = useState(false);
  const rejected = cards.filter((c) => c.stage === "rejected");
  return (
    <div className="mt-4">
      <div className="-mx-4 overflow-x-auto px-4 pb-3 lg:mx-0 lg:px-0" role="region" aria-label="Production board" tabIndex={0}>
        <div className="flex gap-3" style={{ width: "max-content" }}>
          {STAGES.map(([key, label]) => {
            const col = cards.filter((c) => c.stage === key);
            return (
              <section key={key} className="w-60 shrink-0 rounded-xl border border-line bg-panel" aria-label={label}>
                <header className="flex items-center justify-between border-b border-line/70 px-3 py-2">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</h2>
                  <span className="num text-[11px] text-muted">{col.length}</span>
                </header>
                <div className="max-h-[60vh] min-h-24 space-y-2 overflow-y-auto p-2">
                  {col.length === 0 && <div className="py-4 text-center text-[11px] text-muted/60">empty</div>}
                  {col.map((c) => <Card key={c.kind + c.id} c={c} />)}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <div className="mt-2">
        <button className="text-xs text-muted hover:text-fg" onClick={() => setShowRejected((v) => !v)} aria-expanded={showRejected}>
          {showRejected ? "▾" : "▸"} Rejected ({rejected.length})
        </button>
        {showRejected && <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{rejected.length ? rejected.map((c) => <Card key={c.id} c={c} />) : <p className="text-xs text-muted">None.</p>}</div>}
      </div>
    </div>
  );
}
