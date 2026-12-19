// ActivityFeed — chronological list of real backend events. Simulated (demo) items are always labelled.
import Link from "next/link";
import type { ReactNode } from "react";
import { ago, cx } from "@/components/pw/ui";

export interface ActivityItem { id: string; actor: string; message: string; at: string; simulated?: boolean; href?: string; tone?: "default" | "success" | "warning" | "danger" }
const DOT = { default: "bg-os-text2/60", success: "bg-os-success", warning: "bg-os-warning", danger: "bg-os-danger" };

export function ActivityFeed({ items, empty = "No activity recorded yet.", limit, simTag }: { items: ActivityItem[]; empty?: ReactNode; limit?: number; simTag?: ReactNode }) {
  const list = limit ? items.slice(0, limit) : items;
  if (!list.length) return <p className="py-6 text-center text-[13px] text-os-text2">{empty}</p>;
  return (
    <ol className="relative">
      <span aria-hidden className="absolute bottom-2 left-[5px] top-2 w-px bg-white/[0.07]" />
      {list.map((e) => {
        const row = (
          <>
            <span aria-hidden className={cx("relative z-10 mt-[7px] h-[11px] w-[11px] shrink-0 rounded-full border-2 border-os-bg2", DOT[e.tone ?? "default"])} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-snug text-os-text"><span className="font-mono text-[11.5px] text-os-accent">{e.actor}</span> <span className="text-os-text/90">{e.message}</span></p>
              <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-os-text2"><time dateTime={e.at}>{ago(e.at)}</time>{e.simulated && simTag}</div>
            </div>
          </>
        );
        return (
          <li key={e.id}>
            {e.href ? <Link href={e.href} className="flex gap-3 rounded-xl py-2 pr-2 hover:bg-white/[0.03]">{row}</Link> : <div className="flex gap-3 py-2">{row}</div>}
          </li>
        );
      })}
    </ol>
  );
}
