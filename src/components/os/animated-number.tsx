"use client";
// Animated numerical counter: tweens from the previous value in 350 ms; respects reduced motion; SSR renders the final value.
import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export type NumberFormat = "usd" | "usd-compact" | "int" | "pct" | "decimal";

export function formatNumber(n: number, f: NumberFormat) {
  if (!Number.isFinite(n)) return "—";
  switch (f) {
    case "usd": return `$${n.toLocaleString("en-US", { minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0, maximumFractionDigits: 2 })}`;
    case "usd-compact": return Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(Math.abs(n) >= 10_000 ? 0 : 1)}K` : `$${Math.round(n).toLocaleString("en-US")}`;
    case "pct": return `${Math.round(n * 100)}%`;
    case "decimal": return n.toFixed(1);
    default: return Math.round(n).toLocaleString("en-US");
  }
}

export function AnimatedNumber({ value, format = "int", className }: { value: number; format?: NumberFormat; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const mounted = useRef(false);
  useEffect(() => {
    // First mount counts up from zero once; later changes tween from the last value.
    const start = mounted.current ? from.current : 0;
    mounted.current = true;
    from.current = value;
    if (reduce || start === value) { setShown(value); return; }
    const c = animate(start, value, { duration: 0.35, ease: [0.22, 1, 0.36, 1], onUpdate: setShown });
    return () => c.stop();
  }, [value, reduce]);
  // While tweening, show the precision of the target to avoid flicker between "$1" and "$1.37".
  const v = format === "usd" && Math.abs(value % 1) > 0.001 ? shown : format === "decimal" || format === "pct" ? shown : Math.round(shown);
  // Screen readers get the final value once; the tweening digits are hidden from them.
  return <span className={className}><span className="sr-only">{formatNumber(value, format)}</span><span aria-hidden>{formatNumber(v, format)}</span></span>;
}
