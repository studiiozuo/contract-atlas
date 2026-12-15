"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import type { CompanyStatus } from "@sp/db";
import { COMPANY_STATUSES } from "@sp/db/types";
import { setLeadStatus } from "@/app/actions";
import type { PipelineCard } from "@/lib/data";
import { COMPANY_LOOK, StatusPill } from "@/lib/status";
import { cn } from "@/lib/utils";

function Card({ card, overlay }: { card: PipelineCard; overlay?: boolean }) {
  return (
    <div className={cn("rounded-md border bg-card p-2.5 text-sm shadow-xs", overlay && "rotate-1 shadow-lg ring-2 ring-signal")}>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/leads/${card.id}`} className="min-w-0 font-medium leading-snug hover:underline" onPointerDown={(e) => e.stopPropagation()}>
          {card.name}
        </Link>
        {card.score !== null && <span className="tabular shrink-0 rounded bg-muted px-1.5 text-xs font-semibold">{card.score}</span>}
      </div>
      <div className="mt-1 truncate text-xs text-muted-foreground">{[card.industry, card.location].filter(Boolean).join(" · ") || card.domain}</div>
    </div>
  );
}

function DraggableCard({ card, pending }: { card: PipelineCard; pending: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id, data: { card } });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="Draggable lead"
      aria-label={`${card.name}, ${COMPANY_LOOK[card.status].label}`}
      className={cn("cursor-grab touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", (isDragging || pending) && "opacity-40")}
    >
      <Card card={card} />
    </li>
  );
}

function Column({ status, cards, pendingIds }: { status: CompanyStatus; cards: PipelineCard[]; pendingIds: Set<string> }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={COMPANY_LOOK[status].label}
      className={cn("flex w-56 shrink-0 flex-col rounded-lg border bg-muted/50 transition-colors", isOver && "border-signal bg-signal-soft")}
    >
      <header className="flex items-center justify-between gap-2 px-2.5 py-2">
        <StatusPill look={COMPANY_LOOK[status]} />
        <span className="tabular text-xs font-medium text-muted-foreground">{cards.length}</span>
      </header>
      <ul className="grid max-h-[calc(100vh-14rem)] min-h-24 content-start gap-2 overflow-y-auto px-2 pb-2">
        {cards.map((c) => <DraggableCard key={c.id} card={c} pending={pendingIds.has(c.id)} />)}
      </ul>
    </section>
  );
}

export function Board({ cards: initial }: { cards: PipelineCard[] }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [active, setActive] = useState<PipelineCard | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [, start] = useTransition();
  useEffect(() => setCards(initial), [initial]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  function onDragStart(e: DragStartEvent) {
    setActive((e.active.data.current?.card as PipelineCard) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    const card = e.active.data.current?.card as PipelineCard | undefined;
    const to = e.over?.id as CompanyStatus | undefined;
    if (!card || !to || card.status === to) return;
    const from = card.status;
    // Optimistic move; roll back if the server refuses.
    setCards((cs) => cs.map((c) => (c.id === card.id ? { ...c, status: to } : c)));
    setPendingIds((s) => new Set(s).add(card.id));
    start(async () => {
      const r = await setLeadStatus([card.id], to);
      setPendingIds((s) => { const n = new Set(s); n.delete(card.id); return n; });
      if (!r.ok) {
        setCards((cs) => cs.map((c) => (c.id === card.id ? { ...c, status: from } : c)));
        toast.error(r.error);
        return;
      }
      toast.success(`${card.name}: ${COMPANY_LOOK[from].label} → ${COMPANY_LOOK[to].label}`);
      router.refresh();
    });
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up ${(active.data.current?.card as PipelineCard)?.name}.`,
          onDragOver: ({ over }) => (over ? `Over ${COMPANY_LOOK[over.id as CompanyStatus]?.label}.` : "Not over a column."),
          onDragEnd: ({ active, over }) => over ? `Moved ${(active.data.current?.card as PipelineCard)?.name} to ${COMPANY_LOOK[over.id as CompanyStatus]?.label}.` : "Dropped.",
          onDragCancel: () => "Move cancelled.",
        },
      }}
    >
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
        {COMPANY_STATUSES.map((s) => (
          <Column key={s} status={s} cards={cards.filter((c) => c.status === s)} pendingIds={pendingIds} />
        ))}
      </div>
      <DragOverlay>{active ? <Card card={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
