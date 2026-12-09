"use client";
import { Building2, Globe, GlobeLock, Layers, Radar, Target, Bot, CircleDollarSign } from "lucide-react";
import { motion } from "motion/react";
import { useStore } from "@/lib/store/store";
import { useScoredRows } from "@/lib/store/selectors";
import { formatUsd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export function MetricsBar() {
  const rows = useScoredRows();
  const scan = useStore((s) => s.scan);
  const agents = useStore((s) => s.agents);
  const usage = useStore((s) => s.usage);
  const mode = useStore((s) => s.mode);
  const demo = scan.mode === "demo" && rows.length > 0;

  const withSite = rows.filter((b) => b.websiteState === "listed").length;
  const noSite = rows.filter((b) => b.websiteState === "not_listed").length;
  const cats = new Set(rows.map((b) => b.categoryId).filter(Boolean)).size;
  const high = rows.filter((b) => b.score.score >= 80).length;
  const active = Object.values(agents).filter((a) => ["searching", "analyzing", "rate_limited", "waiting_approval"].includes(a.state)).length;
  const prog = scan.tilesTotal ? scan.tilesDone / scan.tilesTotal : 0;
  const scanLabel =
    scan.status === "running" ? `${Math.round(prog * 100)}%` : scan.status === "done" ? "Complete" : scan.status === "awaiting_approval" ? "Awaiting OK" : scan.status === "failed" ? "Stopped" : "Idle";

  const items = [
    { icon: Building2, label: "Discovered", value: rows.length, color: "var(--text)", tid: "metric-discovered" },
    { icon: Layers, label: "Categories", value: cats, color: "var(--blue)" },
    { icon: Globe, label: "With website", value: withSite, color: "var(--cyan)" },
    { icon: GlobeLock, label: "No website listed", value: noSite, color: "var(--amber)", tid: "metric-no-website" },
    { icon: Target, label: "High priority", value: high, color: "var(--radar)" },
    { icon: Bot, label: "Active agents", value: `${active}/6`, color: "var(--purple)" },
    { icon: Radar, label: "Scan", value: scanLabel, color: "var(--radar)", progress: scan.status === "running" ? prog : undefined },
    {
      icon: CircleDollarSign,
      label: mode === "demo" ? "API spend (month)" : "Est. API cost (month)",
      value: usage ? formatUsd(usage.month.cost) : "—",
      sub: usage ? `${usage.month.requests} req · budget $${usage.limits.monthlyBudget}` : undefined,
      color: "var(--amber)",
    },
  ];

  return (
    <div className="scroll-thin flex shrink-0 gap-px overflow-x-auto border-b border-line bg-line" role="region" aria-label="Intelligence metrics">
      {items.map((m) => (
        <div key={m.label} className="relative flex min-w-[128px] flex-1 items-center gap-2.5 bg-panel px-3 py-2" data-testid={m.tid}>
          <m.icon className="size-4 shrink-0" style={{ color: m.color }} />
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10.5px] uppercase tracking-wider text-muted">
              <span className="truncate">{m.label}</span>
              {demo && m.label !== "Active agents" && !m.label.includes("API") && <span className="rounded bg-amber/15 px-1 text-[9px] font-semibold text-amber">DEMO</span>}
            </div>
            <motion.div key={String(m.value)} initial={{ opacity: 0.4, y: 2 }} animate={{ opacity: 1, y: 0 }} className={cn("tabular text-[17px] font-semibold leading-6")}>
              {m.value}
            </motion.div>
            {m.sub && <div className="truncate text-[10px] text-muted">{m.sub}</div>}
          </div>
          {m.progress != null && (
            <div className="absolute inset-x-0 bottom-0 h-0.5 bg-bg-2">
              <div className="h-full bg-radar transition-[width] duration-300" style={{ width: `${m.progress * 100}%` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
