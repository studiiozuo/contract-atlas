"use client";
import { memo } from "react";
import { cn } from "@/lib/utils";

/** Business pin, shared by both map renderers. */
export const MarkerDot = memo(function MarkerDot({
  color,
  selected,
  hovered,
  fresh,
  closed,
  priority,
  label,
}: {
  color: string;
  selected: boolean;
  hovered: boolean;
  fresh: boolean;
  closed: boolean;
  priority: boolean;
  label: string;
}) {
  return (
    <span className="relative grid place-items-center" aria-label={label}>
      {fresh && <span className="absolute size-6 rounded-full" style={{ background: color, animation: "ping-soft 1.4s ease-out 2" }} />}
      {selected && <span className="absolute size-7 rounded-full border-2" style={{ borderColor: color, boxShadow: `0 0 18px ${color}` }} />}
      <span
        className={cn("relative block rounded-full border-2 transition-transform", selected || hovered ? "size-4 scale-110" : "size-3", closed && "opacity-45")}
        style={{ background: color, borderColor: "var(--bg)", boxShadow: `0 0 ${selected ? 14 : 8}px ${color}99` }}
      />
      {priority && !closed && <span className="absolute -right-1 -top-1 size-1.5 rounded-full bg-white ring-2 ring-radar" />}
    </span>
  );
});
