// AgentStatusCard — one agent's live state with a real-time indicator. State comes from backend execution events.
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/pw/ui";

export type AgentTone = "muted" | "violet" | "cyan" | "emerald" | "amber" | "red";
const DOT: Record<AgentTone, string> = { muted: "bg-os-text2/50", violet: "bg-os-accent", cyan: "bg-os-info", emerald: "bg-os-success", amber: "bg-os-warning", red: "bg-os-danger" };
const TXT: Record<AgentTone, string> = { muted: "text-os-text2", violet: "text-os-accent", cyan: "text-os-info", emerald: "text-os-success", amber: "text-os-warning", red: "text-os-danger" };

export interface AgentStatusCardProps { href: string; name: string; code: string; role?: string; stateLabel: string; tone: AgentTone; avatar: ReactNode; task?: string | null; live?: boolean; compact?: boolean }

export function AgentStatusCard({ href, name, code, role, stateLabel, tone, avatar, task, live, compact }: AgentStatusCardProps) {
  const working = live && tone !== "muted";
  return (
    <Link href={href} className="group flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-2.5 transition duration-200 hover:border-white/[0.12] hover:bg-white/[0.04]">
      <div className="relative shrink-0">
        {avatar}
        <span className={cx("absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-os-bg2", DOT[tone], working && "os-live-dot")} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5"><span className="truncate text-[13px] font-medium">{name}</span><span className="shrink-0 font-mono text-[10.5px] text-os-text2">{code}</span></div>
        <div className={cx("truncate text-[12px]", TXT[tone])}>{stateLabel}{!compact && role ? <span className="text-os-text2"> · {role}</span> : null}</div>
        {!compact && task && <div className="truncate text-[11.5px] text-os-text2">{task}</div>}
      </div>
    </Link>
  );
}
