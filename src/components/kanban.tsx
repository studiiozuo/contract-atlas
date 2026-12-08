"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { PIPELINE_STAGES, type PipelineStage } from "@/lib/types";
import type { OppRow } from "@/lib/rows";
import { Badge, TierBadge, cn } from "./ui";
import { api } from "./client-utils";
import { date, daysUntil, money } from "@/lib/format";

export interface KanbanCard extends OppRow {
  assignedAgent?: string;
  openTasks: number;
  risk: "ok" | "warn" | "block";
}

function Card({ c }: { c: KanbanCard }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: c.id });
  const d = daysUntil(c.deadline);
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn("cursor-grab rounded border border-line bg-panel p-2 text-xs shadow-sm active:cursor-grabbing", isDragging && "z-50 opacity-80 shadow-lg")}
    >
      <div className="mb-1 flex items-center justify-between gap-1">
        <TierBadge tier={c.tier} score={c.score} />
        <span className={cn("h-2 w-2 rounded-full", c.risk === "block" ? "bg-neg" : c.risk === "warn" ? "bg-warn" : "bg-pos")} title={`Risk: ${c.risk}`} />
      </div>
      <Link href={`/opportunities/${c.id}`} onPointerDown={(e) => e.stopPropagation()} className="line-clamp-2 font-medium hover:text-accent">{c.title}</Link>
      <div className="mt-1 grid grid-cols-2 gap-x-2 text-[10.5px] text-muted">
        <span>Value {money(c.revenue, true)}</span>
        <span className={c.profit === null ? "text-muted" : c.profit >= 0 ? "text-pos" : "text-neg"}>Profit {money(c.profit, true)}</span>
        <span className={cn(d !== null && d >= 0 && d <= 7 && "text-warn")}>{c.deadline ? `${date(c.deadline)}` : "No deadline"}</span>
        <span>{c.openTasks} open task{c.openTasks === 1 ? "" : "s"}</span>
      </div>
      {c.assignedAgent && <div className="mt-1"><Badge>{c.assignedAgent}</Badge></div>}
      {c.isSample && <div className="mt-1"><Badge tone="warn">sample</Badge></div>}
    </div>
  );
}

function Column({ stage, cards }: { stage: PipelineStage; cards: KanbanCard[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <div ref={setNodeRef} className={cn("flex w-60 shrink-0 flex-col rounded-md border border-line bg-panel-2/60", isOver && "border-accent")}>
      <div className="flex items-center justify-between border-b border-line px-2 py-1.5 text-[11px] font-semibold">
        <span>{stage}</span>
        <span className="text-muted">{cards.length}</span>
      </div>
      <div className="flex min-h-24 flex-col gap-1.5 p-1.5">{cards.map((c) => <Card key={c.id} c={c} />)}</div>
    </div>
  );
}

export function Kanban({ cards: initial }: { cards: KanbanCard[] }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [msg, setMsg] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const onEnd = async (e: DragEndEvent) => {
    const stage = e.over?.id as PipelineStage | undefined;
    const id = String(e.active.id);
    const card = cards.find((c) => c.id === id);
    if (!stage || !card || card.pipelineStage === stage) return;
    let lossReason: string | undefined;
    if (stage === "Lost") {
      lossReason = prompt("Reason for loss (used to improve future recommendations)") ?? undefined;
      if (!lossReason) return;
    }
    if (stage === "Submitted" && !confirm("Confirm: you have personally reviewed and submitted this bid through the buyer's official channel? Contract Atlas never submits bids.")) return;
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, pipelineStage: stage } : c)));
    try {
      await api(`/api/opportunities/${id}`, "PATCH", { pipelineStage: stage, lossReason });
      setMsg(`Moved to ${stage}`);
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error");
      setCards(initial);
    }
  };
  return (
    <div>
      {msg && <div className="mb-1 text-[11px] text-muted">{msg}</div>}
      <DndContext id="pipeline-board" sensors={sensors} onDragEnd={onEnd}>
        <div className="flex gap-2 overflow-x-auto pb-3">
          {PIPELINE_STAGES.map((s) => <Column key={s} stage={s} cards={cards.filter((c) => c.pipelineStage === s)} />)}
        </div>
      </DndContext>
    </div>
  );
}
