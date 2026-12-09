"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, ChevronUp, ScrollText, Building } from "lucide-react";
import { setUI, useStore } from "@/lib/store/store";
import type { AgentId } from "@/lib/types";
import { AGENT_META, AGENT_ORDER, STATE_META } from "./meta";
import { Workstation } from "./workstation";
import { cn } from "@/lib/utils";

export function AgentHQ({ mobile }: { mobile?: boolean }) {
  const open = useStore((s) => s.ui.agentsOpen) || !!mobile;
  const agents = useStore((s) => s.agents);
  return (
    <section className={cn("shrink-0 border-t border-line bg-bg-2/70", mobile && "flex h-full flex-col")} aria-label="Agent headquarters" data-testid="agent-hq">
      <div className="flex h-8 items-center gap-2 px-3">
        <Building className="size-3.5 text-muted" />
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Intelligence HQ</h2>
        <div className="ml-2 flex items-center gap-2">
          {AGENT_ORDER.map((id) => (
            <span key={id} className="flex items-center gap-1 text-[10px] text-muted" title={`${AGENT_META[id].name}: ${STATE_META[agents[id].state].label}`}>
              <span className={cn("size-1.5 rounded-full", ["searching", "analyzing"].includes(agents[id].state) && "animate-pulse")} style={{ background: STATE_META[agents[id].state].color }} />
              <span className="hidden xl:inline">{AGENT_META[id].name}</span>
            </span>
          ))}
        </div>
        {!mobile && (
          <button
            className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted hover:bg-panel hover:text-fg"
            onClick={() => setUI({ agentsOpen: !open })}
            aria-expanded={open}
            data-testid="toggle-agents"
          >
            {open ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />} {open ? "Collapse" : "Expand"} (A)
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className={cn("overflow-hidden", mobile && "min-h-0 flex-1 overflow-y-auto")}
          >
            <div className={cn("grid gap-2 px-3 pb-3", mobile ? "grid-cols-2" : "grid-cols-[repeat(6,minmax(0,1fr))_minmax(260px,320px)]")}>
              {AGENT_ORDER.map((id) => (
                <Workstation key={id} id={id} rt={agents[id]} compact={mobile} />
              ))}
              <ActivityLog className={mobile ? "col-span-2 h-80" : "h-[208px]"} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function ActivityLog({ className }: { className?: string }) {
  const log = useStore((s) => s.log);
  const [filter, setFilter] = useState<AgentId | "all">("all");
  const items = filter === "all" ? log : log.filter((l) => l.agent === filter);
  return (
    <div className={cn("flex min-w-0 flex-col rounded-xl border border-line bg-panel", className)} data-testid="activity-log">
      <div className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5">
        <ScrollText className="size-3.5 text-muted" />
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Activity log</span>
        <select value={filter} onChange={(e) => setFilter(e.target.value as AgentId | "all")} className="ml-auto rounded border border-line bg-panel-2 px-1 text-[10.5px]" aria-label="Filter log by agent">
          <option value="all">All agents</option>
          {AGENT_ORDER.map((id) => (
            <option key={id} value={id}>
              {AGENT_META[id].name}
            </option>
          ))}
        </select>
      </div>
      <ol className="scroll-thin flex-1 space-y-1 overflow-y-auto p-2 text-[11.5px]" aria-live="polite">
        {items.length === 0 && <li className="text-muted">Agents are standing by. Start a scan or give COMMANDER an instruction.</li>}
        {items.map((l) => (
          <li key={l.id} className="flex gap-1.5">
            <span className="tabular shrink-0 text-[10px] leading-[17px] text-muted">{new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
            <span className="shrink-0 text-[10px] font-semibold leading-[17px]" style={{ color: AGENT_META[l.agent].color === "#E2E8F0" ? "var(--text)" : AGENT_META[l.agent].color }}>
              {AGENT_META[l.agent].name}
            </span>
            <span className={cn(l.level === "error" ? "text-danger" : l.level === "warn" ? "text-amber" : l.level === "success" ? "text-radar" : "")}>{l.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
