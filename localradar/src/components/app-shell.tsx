"use client";
import { useEffect } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { Filter, List, Map as MapIcon, Bot } from "lucide-react";
import { useStore, setUI } from "@/lib/store/store";
import { refreshUsage } from "@/lib/agents/orchestrator";
import { TooltipProvider } from "./ui/tooltip";
import { TopNav } from "./top-nav";
import { MetricsBar } from "./metrics-bar";
import { FilterPanel } from "./filter-panel";
import { MapArea } from "./map/map-area";
import { ResultsPanel } from "./results/results-panel";
import { AgentHQ } from "./agents/agent-hq";
import { SettingsDialog } from "./settings/settings-dialog";
import { PipelineDialog } from "./pipeline-dialog";
import { CompareDialog } from "./compare-dialog";
import { HelpDialog } from "./help-dialog";
import { useShortcuts } from "./use-shortcuts";
import { useAuthSync } from "./use-auth-sync";
import { useIsDesktop } from "./use-media";
import { cn } from "@/lib/utils";

export function AppShell() {
  const theme = useStore((s) => s.theme);
  const motionPref = useStore((s) => s.reducedMotion);
  const ui = useStore((s) => s.ui);
  const desktop = useIsDesktop();
  useShortcuts();
  useAuthSync();

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("dark", theme === "dark");
    el.dataset.motion = motionPref === "on" ? "reduce" : motionPref === "off" ? "full" : "system";
  }, [theme, motionPref]);

  useEffect(() => {
    void refreshUsage();
    const t = setInterval(() => void refreshUsage(), 60_000);
    return () => clearInterval(t);
  }, []);

  const full = ui.fullscreen;

  return (
    <MotionConfig reducedMotion={motionPref === "on" ? "always" : motionPref === "off" ? "never" : "user"}>
      <TooltipProvider>
        <div className="flex h-dvh flex-col overflow-hidden bg-bg text-fg">
          {!full && <TopNav />}
          {!full && <MetricsBar />}
          <div className="relative flex min-h-0 flex-1">
            {desktop && !full && (
              <SidePanel open={ui.leftOpen} side="left" width={264}>
                <FilterPanel />
              </SidePanel>
            )}
            <main className="relative min-w-0 flex-1" aria-label="Map">
              <MapArea />
            </main>
            {desktop && !full && (
              <SidePanel open={ui.rightOpen} side="right" width={352}>
                <ResultsPanel />
              </SidePanel>
            )}
            {!desktop && !full && <MobileSheets />}
          </div>
          {desktop && !full && <AgentHQ />}
          {!desktop && !full && <MobileTabs />}
        </div>
        <SettingsDialog />
        <PipelineDialog />
        <CompareDialog />
        <HelpDialog />
        <Toaster theme={theme} position="bottom-right" richColors closeButton toastOptions={{ className: "!text-[13px]" }} />
      </TooltipProvider>
    </MotionConfig>
  );
}

function SidePanel({ open, side, width, children }: { open: boolean; side: "left" | "right"; width: number; children: React.ReactNode }) {
  return (
    <motion.aside
      initial={false}
      animate={{ width: open ? width : 0, opacity: open ? 1 : 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 38 }}
      className={cn("relative z-10 shrink-0 overflow-hidden bg-panel-2/60", side === "left" ? "border-r border-line" : "border-l border-line")}
      aria-hidden={!open}
      aria-label={side === "left" ? "Discovery controls" : "Business intelligence"}
    >
      <div style={{ width }} className="h-full">
        {children}
      </div>
    </motion.aside>
  );
}

function MobileSheets() {
  const tab = useStore((s) => s.ui.mobileTab);
  const detailOpen = useStore((s) => s.detailOpen);
  const show = tab === "results" && detailOpen ? "results" : tab;
  return (
    <AnimatePresence>
      {show !== "map" && (
        <motion.div
          key={show}
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 z-30 bg-bg"
        >
          {show === "filters" && <FilterPanel />}
          {show === "results" && <ResultsPanel />}
          {show === "agents" && <AgentHQ mobile />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function MobileTabs() {
  const tab = useStore((s) => s.ui.mobileTab);
  const count = useStore((s) => s.businesses.length);
  const busy = useStore((s) => Object.values(s.agents).some((a) => !["idle", "completed"].includes(a.state)));
  const items = [
    { id: "map", label: "Map", icon: MapIcon },
    { id: "filters", label: "Filters", icon: Filter },
    { id: "results", label: `Results${count ? ` (${count})` : ""}`, icon: List },
    { id: "agents", label: "Agents", icon: Bot },
  ] as const;
  return (
    <nav className="grid grid-cols-4 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]" aria-label="Sections">
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => setUI({ mobileTab: it.id })}
          className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px]", tab === it.id ? "text-radar" : "text-muted")}
          aria-current={tab === it.id ? "page" : undefined}
        >
          <it.icon className="size-5" />
          {it.label}
          {it.id === "agents" && busy && <span className="absolute right-[30%] top-1.5 size-2 animate-pulse rounded-full bg-radar" />}
        </button>
      ))}
    </nav>
  );
}
