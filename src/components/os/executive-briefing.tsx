"use client";
// ExecutiveBriefing — personalised greeting plus an operational briefing.
// The briefing lines are COMPUTED from connected workspace data on the server (deterministic, no invented figures).
// `source` states where they came from so the reader always knows whether a model wrote them.
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "@/components/pw/ui";

export interface BriefingLine { id: string; text: string; tone?: "default" | "success" | "warning" | "danger"; href?: string; cta?: string }
const DOT = { default: "bg-os-text2/60", success: "bg-os-success", warning: "bg-os-warning", danger: "bg-os-danger" };

function greeting(h: number) { return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }

export function ExecutiveBriefing({ name, lines, source, headline }: { name?: string | null; lines: BriefingLine[]; source: string; headline?: string }) {
  // Time-of-day is resolved on the client so it matches the operator's clock, not the server's.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const hello = now ? greeting(now.getHours()) : "Welcome back";
  const date = now?.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-os-text2">
        <span suppressHydrationWarning>{date ?? "\u00a0"}</span>
      </div>
      <h1 className="mt-1.5 text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[34px]">
        {hello}{name ? <>, <span className="bg-gradient-to-r from-os-text to-os-accent-hi bg-clip-text text-transparent">{name}</span></> : null}.
      </h1>
      {headline && <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-os-text2">{headline}</p>}
      <div className="mt-5 rounded-[18px] border border-white/[0.06] bg-black/20 p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[11.5px] font-medium tracking-[0.04em] text-os-text2">
          <Sparkles size={13} className="text-os-accent" aria-hidden /> Operational briefing
          <span className="rounded-full border sm:ml-auto border-white/[0.07] px-2 py-px text-[10.5px] tracking-normal">{source}</span>
        </div>
        <ul className="space-y-1.5">
          {lines.map((l) => (
            <li key={l.id} className="flex items-start gap-2.5 text-[13.5px] leading-snug">
              <span aria-hidden className={cx("mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full", DOT[l.tone ?? "default"])} />
              <span className="min-w-0 flex-1 text-os-text/90">{l.text}</span>
              {l.href && <Link href={l.href} className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[12px] text-os-info hover:bg-white/[0.04] hover:text-os-text">{l.cta ?? "Open"}<ArrowUpRight size={12} aria-hidden /></Link>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
