"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useApi } from "@/lib/client";
import { ago } from "@/lib/format";
import { cn, Skeleton } from "./ui";
import type { JobEvent } from "@/lib/types";
import { agentName } from "./agent-names";

const DOT = { info: "bg-info", success: "bg-ok", warn: "bg-warn", error: "bg-bad" } as const;

/** Real-time activity feed of job events (polled; every entry links to the affected entity). */
export function ActivityFeed({ agent, entity, limit = 30, className }: { agent?: string; entity?: string; limit?: number; className?: string }) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (agent) qs.set("agent", agent);
  if (entity) qs.set("entity", entity);
  const q = useApi<{ events: JobEvent[] }>(`/api/events?${qs}`, { refetchInterval: 3000 });
  if (q.isLoading) return <div className="space-y-2 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>;
  if (!q.data?.events.length) return <div className="p-6 text-center text-sm text-muted">No activity yet. Agent events appear here as they happen.</div>;
  return (
    <ul className={cn("divide-y divide-line", className)}>
      <AnimatePresence initial={false}>
        {q.data.events.map((e) => (
          <motion.li key={e.id} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5 px-4 py-2.5">
            <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", DOT[e.level])} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] leading-snug">{e.href ? <Link href={e.href} className="hover:underline">{e.message}</Link> : e.message}</div>
              <div className="mt-0.5 text-[11px] text-muted">{e.agentId ? <Link href={`/agents/${e.agentId}`} className="hover:underline">{agentName(e.agentId)}</Link> : "System"} · {ago(e.at)}</div>
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
