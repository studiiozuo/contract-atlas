"use client";
// BentoGrid — modular 12-column dashboard grid (6 on tablet, 1 on phones).
//  • Drag and drop: grab a card's grip (mouse, or long-press on touch in Edit mode) and drop it on another card.
//  • Keyboard: focus a grip and press ←/↑ to move earlier, →/↓ to move later. Announced to screen readers.
//  • Resize: drag the corner handle (snaps to grid columns and rows) or focus it and use the arrow keys.
//  • Context menu (right-click a card header or press its ⋯ button): expand, width, height, move, reset.
//  • Expand opens the card's detail view in an ExpandablePanel.
//  • Order and sizes persist per layoutKey in localStorage.
import { DndContext, PointerSensor, TouchSensor, closestCenter, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, Check, GripVertical, Maximize2, MoreHorizontal, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { btn, cx } from "@/components/pw/ui";
import { ContextMenu, useContextMenu, type MenuEntry } from "./context-menu";
import { ExpandablePanel } from "./expandable-panel";
import { haptic } from "./haptics";
import { grid as G } from "./tokens";

export interface BentoWidget {
  id: string;
  title: string;
  eyebrow?: string;
  /** Default width in 12-column units. */
  span: number;
  /** Default height in row units (112 px minimum each); content may grow a row. */
  rows?: number;
  minSpan?: number;
  /** Header actions (links, toggles) rendered beside the title. */
  actions?: ReactNode;
  /** Render without the title header (e.g. metric tiles, which label themselves). */
  bare?: boolean;
  /** Detail view for the expand panel; defaults to the card body. */
  expanded?: ReactNode;
  children: ReactNode;
  className?: string;
}

interface Layout { order: string[]; sizes: Record<string, { span: number; rows: number }> }
const STORE_PREFIX = "pixelspun-os:layout:";
const WIDTHS = [{ label: "Small", span: 3 }, { label: "Medium", span: 4 }, { label: "Half", span: 6 }, { label: "Large", span: 8 }, { label: "Full width", span: 12 }];
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
// Drop target = the card under the pointer (what the user is pointing at); nearest card centre as a fallback.
const collision: CollisionDetection = (args) => { const hit = pointerWithin(args).filter((c) => c.id !== args.active.id); return hit.length ? hit : closestCenter(args); };

function defaults(ws: BentoWidget[]): Layout {
  return { order: ws.map((w) => w.id), sizes: Object.fromEntries(ws.map((w) => [w.id, { span: w.span, rows: w.rows ?? 1 }])) };
}
function reconcile(saved: Partial<Layout> | null, ws: BentoWidget[]): Layout {
  const d = defaults(ws);
  if (!saved?.order) return d;
  const ids = new Set(ws.map((w) => w.id));
  const order = [...saved.order.filter((id) => ids.has(id)), ...d.order.filter((id) => !saved.order!.includes(id))];
  const sizes = { ...d.sizes };
  for (const [id, s] of Object.entries(saved.sizes ?? {})) if (ids.has(id) && s) sizes[id] = { span: clamp(Math.round(s.span), 2, 12), rows: clamp(Math.round(s.rows), 1, 6) };
  return { order, sizes };
}

export function BentoGrid({ widgets, layoutKey, toolbarStart }: { widgets: BentoWidget[]; layoutKey: string; toolbarStart?: ReactNode }) {
  const [layout, setLayout] = useState<Layout>(() => defaults(widgets));
  const [ready, setReady] = useState(false);
  const [edit, setEdit] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);
  const dndId = useId(); // stable across SSR/hydration (dnd-kit otherwise uses a module counter)
  const key = STORE_PREFIX + layoutKey;

  // Restore after mount (server renders the default layout, so hydration always matches).
  useEffect(() => {
    try { setLayout(reconcile(JSON.parse(localStorage.getItem(key) ?? "null"), widgets)); } catch { /* corrupt or unavailable storage */ }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(key, JSON.stringify(layout)); } catch { /* quota / private mode */ }
  }, [layout, ready, key]);

  const byId = useMemo(() => new Map(widgets.map((w) => [w.id, w])), [widgets]);
  const title = (id: string) => byId.get(id)?.title ?? id;

  const move = useCallback((id: string, to: number) => {
    setLayout((l) => {
      const from = l.order.indexOf(id);
      const t = clamp(to, 0, l.order.length - 1);
      if (from < 0 || from === t) return l;
      const order = [...l.order];
      order.splice(from, 1);
      order.splice(t, 0, id);
      setAnnounce(`${title(id)} moved to position ${t + 1} of ${order.length}.`);
      return { ...l, order };
    });
    haptic("medium");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byId]);
  const resize = useCallback((id: string, s: Partial<{ span: number; rows: number }>) => {
    setLayout((l) => {
      const cur = l.sizes[id];
      const min = byId.get(id)?.minSpan ?? 3;
      const next = { span: clamp(s.span ?? cur.span, min, 12), rows: clamp(s.rows ?? cur.rows, 1, 6) };
      if (next.span === cur.span && next.rows === cur.rows) return l;
      return { ...l, sizes: { ...l.sizes, [id]: next } };
    });
  }, [byId]);
  const reset = () => { setLayout(defaults(widgets)); setAnnounce("Layout reset to default."); haptic("success"); };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.over.id === e.active.id) return;
    move(String(e.active.id), layout.order.indexOf(String(e.over.id)));
  };
  const isDefault = JSON.stringify(layout) === JSON.stringify(defaults(widgets));
  const ex = expanded ? byId.get(expanded) : undefined;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">{toolbarStart}</div>
        <div className="flex items-center gap-1.5">
          {!isDefault && <button type="button" onClick={reset} className={cx(btn.base, "text-os-text2 hover:bg-white/[0.04] hover:text-os-text")}><RotateCcw size={14} aria-hidden />Reset layout</button>}
          <button type="button" aria-pressed={edit} onClick={() => { setEdit(!edit); haptic("light"); }} className={cx(btn.base, edit ? "bg-os-accent text-os-ink" : "border border-white/[0.08] text-os-text2 hover:text-os-text")}>
            {edit ? <Check size={14} aria-hidden /> : <SlidersHorizontal size={14} aria-hidden />}{edit ? "Done" : "Customize"}
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <DndContext id={dndId} sensors={sensors} collisionDetection={collision} onDragStart={() => haptic("light")} onDragEnd={onDragEnd}>
        <div ref={gridRef} className="os-bento" data-editing={edit || undefined}>
          {layout.order.map((id, i) => {
            const w = byId.get(id);
            if (!w) return null;
            return (
              <BentoCard
                key={id} w={w} size={layout.sizes[id]} index={i} count={layout.order.length} edit={edit} gridRef={gridRef}
                onMove={(to) => move(id, to)} onResize={(s) => resize(id, s)} onExpand={() => setExpanded(id)} onReset={reset}
              />
            );
          })}
        </div>
      </DndContext>
      <ExpandablePanel open={!!ex} onClose={() => setExpanded(null)} title={ex?.title ?? ""} eyebrow={ex?.eyebrow}>
        {ex ? ex.expanded ?? ex.children : null}
      </ExpandablePanel>
    </div>
  );
}

function BentoCard({ w, size, index, count, edit, gridRef, onMove, onResize, onExpand, onReset }: {
  w: BentoWidget; size: { span: number; rows: number }; index: number; count: number; edit: boolean; gridRef: React.RefObject<HTMLDivElement | null>;
  onMove: (to: number) => void; onResize: (s: Partial<{ span: number; rows: number }>) => void; onExpand: () => void; onReset: () => void;
}) {
  const { attributes, listeners, setNodeRef: dragRef, transform, isDragging } = useDraggable({ id: w.id });
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: w.id });
  const cardRef = useRef<HTMLElement | null>(null);
  const menu = useContextMenu();
  const [resizing, setResizing] = useState(false);

  const style = {
    "--span": size.span,
    "--span-md": clamp(Math.round(size.span / 2), 2, 6),
    "--rows": size.rows,
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    zIndex: isDragging ? 40 : undefined,
  } as CSSProperties;

  // Corner resize: snap pointer movement to grid columns/rows of the current breakpoint.
  const startResize = (e: React.PointerEvent) => {
    const g = gridRef.current, card = cardRef.current;
    if (!g || !card) return;
    const cols = getComputedStyle(g).gridTemplateColumns.split(" ").length;
    if (cols < 2) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const colW = (g.clientWidth - G.gap * (cols - 1)) / cols;
    const rect = card.getBoundingClientRect();
    const x0 = e.clientX, y0 = e.clientY, unit = 12 / cols;
    let last = `${size.span}x${size.rows}`;
    setResizing(true);
    const mv = (ev: PointerEvent) => {
      const c = clamp(Math.round((rect.width + ev.clientX - x0 + G.gap) / (colW + G.gap)), 1, cols) * unit;
      const r = clamp(Math.round((rect.height + ev.clientY - y0 + G.gap) / (G.rowUnit + G.gap)), 1, 6);
      if (`${c}x${r}` !== last) { last = `${c}x${r}`; haptic("light"); onResize({ span: c, rows: r }); }
    };
    const up = () => { setResizing(false); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const resizeKeys = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!d) return;
    e.preventDefault();
    onResize({ span: size.span + d[0], rows: size.rows + d[1] });
  };
  const gripKeys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); onMove(index - 1); }
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); onMove(index + 1); }
    else if (e.key === "Home") { e.preventDefault(); onMove(0); }
    else if (e.key === "End") { e.preventDefault(); onMove(count - 1); }
  };

  const items: MenuEntry[] = [
    { id: "expand", label: "Expand details", icon: <Maximize2 size={14} />, onSelect: onExpand },
    { type: "separator", id: "s1" },
    { type: "label", id: "lw", label: "Width" },
    ...WIDTHS.filter((x) => x.span >= (w.minSpan ?? 3)).map((x) => ({ id: `w${x.span}`, label: x.label, checked: size.span === x.span, onSelect: () => onResize({ span: x.span }) })),
    { type: "label", id: "lh", label: "Height" },
    ...[1, 2, 3, 4].map((r) => ({ id: `h${r}`, label: ["Compact", "Standard", "Tall", "Extra tall"][r - 1], checked: size.rows === r, onSelect: () => onResize({ rows: r }) })),
    { type: "separator", id: "s2" },
    { id: "up", label: "Move earlier", icon: <ArrowUp size={14} />, disabled: index === 0, onSelect: () => onMove(index - 1) },
    { id: "down", label: "Move later", icon: <ArrowDown size={14} />, disabled: index === count - 1, onSelect: () => onMove(index + 1) },
    { id: "reset", label: "Reset layout", icon: <RotateCcw size={14} />, onSelect: onReset },
  ];

  const grip = (
    <button
      type="button" {...attributes} {...listeners} onKeyDown={gripKeys}
      aria-label={`Reorder ${w.title}. Position ${index + 1} of ${count}. Use arrow keys to move.`} aria-roledescription="draggable card"
      className={cx("grid h-8 w-8 touch-none place-items-center rounded-lg text-os-text2 transition-opacity duration-200 hover:bg-white/[0.06] hover:text-os-text cursor-grab active:cursor-grabbing pointer-coarse:h-10 pointer-coarse:w-10",
        edit ? "opacity-100" : "opacity-0 focus-visible:opacity-100 group-hover/card:opacity-100 pointer-coarse:hidden")}
    >
      <GripVertical size={15} aria-hidden />
    </button>
  );
  const controls = (
    <div className="flex shrink-0 items-center gap-0.5">
      {grip}
      <button type="button" onClick={onExpand} aria-label={`Expand ${w.title}`} className="grid h-8 w-8 place-items-center rounded-lg text-os-text2 transition hover:bg-white/[0.06] hover:text-os-text pointer-coarse:h-10 pointer-coarse:w-10"><Maximize2 size={14} aria-hidden /></button>
      <button type="button" onClick={(e) => menu.openFrom(e.currentTarget)} aria-haspopup="menu" aria-label={`${w.title} options`} className="grid h-8 w-8 place-items-center rounded-lg text-os-text2 transition hover:bg-white/[0.06] hover:text-os-text pointer-coarse:h-10 pointer-coarse:w-10"><MoreHorizontal size={15} aria-hidden /></button>
    </div>
  );

  return (
    <article
      ref={(n) => { dragRef(n); dropRef(n); cardRef.current = n; }}
      data-widget={w.id} data-compact={size.span <= 3 ? "" : undefined} aria-label={w.title} style={style}
      className={cx(
        "group/card os-glass flex min-w-0 flex-col rounded-[24px] transition-[box-shadow,outline-color] duration-200",
        !isDragging && !resizing && "os-lift",
        isDragging && "opacity-90 shadow-[var(--os-shadow-lift)]",
        isOver && !isDragging && "outline outline-2 outline-offset-2 outline-os-accent/60",
        edit && "outline outline-1 outline-dashed outline-offset-[3px] outline-white/10",
        w.className,
      )}
    >
      {w.bare ? (
        <div className="relative flex min-h-0 flex-1 flex-col p-4 sm:p-5" onContextMenu={menu.onContextMenu}>
          {/* Editing: controls get their own row so they never cover the tile's label. Otherwise they float on hover/focus. */}
          {edit ? <div className="-mr-2 -mt-2 mb-1 flex justify-end">{controls}</div>
            : <div className="os-glass-strong absolute right-2 top-2 z-10 rounded-xl opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover/card:opacity-100 pointer-coarse:hidden">{controls}</div>}
          {w.children}
        </div>
      ) : (
        <>
          <header className="flex min-h-14 items-start gap-2 px-5 pb-1 pt-4" onContextMenu={menu.onContextMenu}>
            <div className="min-w-0 flex-1 pt-1">
              {w.eyebrow && <div className="os-label">{w.eyebrow}</div>}
              <h2 className="truncate text-[14.5px] font-medium tracking-[-0.01em]">{w.title}</h2>
            </div>
            {w.actions && <div className="flex shrink-0 items-center gap-1 pt-0.5">{w.actions}</div>}
            {controls}
          </header>
          <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 pt-2">{w.children}</div>
        </>
      )}
      <button
        type="button" onPointerDown={startResize} onKeyDown={resizeKeys}
        aria-label={`Resize ${w.title}: ${size.span} of 12 columns, ${size.rows} rows. Arrow keys change size.`}
        className={cx("absolute bottom-1.5 right-1.5 hidden h-6 w-6 touch-none cursor-nwse-resize place-items-center rounded-md text-os-text2 transition-opacity duration-200 hover:text-os-text md:grid",
          edit || resizing ? "opacity-100" : "opacity-0 focus-visible:opacity-100 group-hover/card:opacity-70")}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
      </button>
      <ContextMenu at={menu.at} onClose={menu.close} items={items} label={`${w.title} options`} />
    </article>
  );
}
