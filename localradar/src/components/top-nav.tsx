"use client";
import { useEffect, useRef } from "react";
import { Activity, Bot, ChevronDown, CircleDollarSign, HelpCircle, KanbanSquare, LogIn, LogOut, MapPin, Moon, Search, Settings, Sun, User, Wand2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { setUI, set, useStore } from "@/lib/store/store";
import { formatUsd } from "@/lib/pricing";
import { supabaseBrowser } from "@/lib/supabase/client";
import { submitCommand } from "@/lib/agents/orchestrator";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Tip } from "./ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "./ui/dropdown";
import { Progress } from "./ui/progress";
import { LocationSearch } from "./location-search";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

export function TopNav() {
  const { mode, theme, label, query } = useStore(useShallow((s) => ({ mode: s.mode, theme: s.theme, label: s.params.locationLabel, query: s.query })));
  return (
    <header className="z-20 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel/80 px-2.5 backdrop-blur lg:gap-3 lg:px-3">
      <Logo />
      <Badge variant={mode === "demo" ? "demo" : "green"} className="shrink-0" data-testid="mode-badge">
        {mode === "demo" ? (
          <>
            DEMO<span className="hidden sm:inline">&nbsp;DATA</span>
          </>
        ) : (
          <>
            LIVE<span className="hidden sm:inline">&nbsp;· GOOGLE</span>
          </>
        )}
      </Badge>
      <GlobalSearch query={query} />
      <Popover>
        <PopoverTrigger asChild>
          <button className="hidden h-8 max-w-56 items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 text-[12.5px] hover:bg-bg-2 md:flex" data-testid="location-chip">
            <MapPin className="size-3.5 text-radar" />
            <span className="truncate">{label}</span>
            <ChevronDown className="size-3.5 text-muted" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-3">
          <p className="mb-2 text-xs text-muted">Search origin</p>
          <LocationSearch />
        </PopoverContent>
      </Popover>
      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        <div className="hidden sm:block">
          <AgentIndicator />
        </div>
        <UsageIndicator />
        <Tip content="Sales pipeline (P)">
          <Button variant="ghost" size="icon" className="hidden sm:inline-flex" onClick={() => setUI({ pipelineOpen: true })} aria-label="Open pipeline">
            <KanbanSquare />
          </Button>
        </Tip>
        <Tip content={theme === "dark" ? "Light mode" : "Dark mode"}>
          <Button variant="ghost" size="icon" className="hidden sm:inline-flex" onClick={() => set({ theme: theme === "dark" ? "light" : "dark" })} aria-label="Toggle theme" data-testid="theme-toggle">
            {theme === "dark" ? <Sun /> : <Moon />}
          </Button>
        </Tip>
        <Tip content="Settings (,)">
          <Button variant="ghost" size="icon" onClick={() => setUI({ settingsOpen: true })} aria-label="Settings" data-testid="open-settings">
            <Settings />
          </Button>
        </Tip>
        <ProfileMenu />
      </div>
    </header>
  );
}

function GlobalSearch({ query }: { query: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const nonce = useStore((s) => s.ui.searchFocusNonce);
  useEffect(() => {
    if (nonce) ref.current?.focus();
  }, [nonce]);
  return (
    <div className="relative min-w-0 max-w-md flex-1">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
      <input
        ref={ref}
        value={query}
        onChange={(e) => set({ query: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Enter" && query.trim().length > 2 && e.metaKey) {
            void submitCommand(`find ${query.trim()}`);
          }
          if (e.key === "Escape") {
            set({ query: "" });
            ref.current?.blur();
          }
        }}
        placeholder="Filter results by name…  ( / )"
        aria-label="Search businesses in current results"
        className="h-8 w-full rounded-lg border border-line bg-panel-2 pl-8 pr-16 text-[13px] outline-none placeholder:text-muted/80 focus:border-blue/60 focus:ring-2 focus:ring-blue/20"
        data-testid="global-search"
      />
      {query.trim().length > 2 && (
        <Tip content="Ask COMMANDER to search Google for this (⌘/Ctrl+Enter)">
          <button
            onClick={() => void submitCommand(`find ${query.trim()}`)}
            className="absolute right-1 top-1 flex h-6 items-center gap-1 rounded-md bg-blue/15 px-1.5 text-[11px] text-blue"
          >
            <Wand2 className="size-3" /> Scan
          </button>
        </Tip>
      )}
    </div>
  );
}

function AgentIndicator() {
  const agents = useStore((s) => s.agents);
  const active = Object.values(agents).filter((a) => ["searching", "analyzing", "rate_limited"].includes(a.state)).length;
  const waiting = Object.values(agents).some((a) => a.state === "waiting_approval");
  return (
    <Tip content={waiting ? "An agent is waiting for your approval" : `${active} agent${active === 1 ? "" : "s"} working`}>
      <button
        onClick={() => setUI({ agentsOpen: true, mobileTab: "agents" })}
        className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] text-muted hover:bg-panel-2"
        aria-label="Agent activity"
        data-testid="agent-indicator"
      >
        <span className="relative">
          <Bot className={cn("size-4", active ? "text-radar" : waiting ? "text-amber" : "")} />
          {(active > 0 || waiting) && <span className={cn("absolute -right-0.5 -top-0.5 size-1.5 animate-pulse rounded-full", waiting ? "bg-amber" : "bg-radar")} />}
        </span>
        <span className="hidden tabular lg:inline">{active}/6</span>
      </button>
    </Tip>
  );
}

function UsageIndicator() {
  const usage = useStore((s) => s.usage);
  const mode = useStore((s) => s.mode);
  if (!usage) return null;
  const pct = usage.limits.monthlyBudget ? usage.month.cost / usage.limits.monthlyBudget : 0;
  const color = pct > 0.9 ? "var(--danger)" : pct > 0.7 ? "var(--amber)" : "var(--radar)";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] text-muted hover:bg-panel-2" aria-label="API usage" data-testid="usage-indicator">
          <CircleDollarSign className="size-4" style={{ color }} />
          <span className="hidden tabular lg:inline">
            {formatUsd(usage.month.cost)} / ${usage.limits.monthlyBudget}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3 text-[13px]">
        <p className="font-medium">Estimated API usage</p>
        <p className="mb-3 text-[11px] text-muted">Application estimates, not Google billing. {mode === "demo" && "Demo scans make no Google requests."}</p>
        <Row label="Today" value={`${formatUsd(usage.today.cost)} of $${usage.limits.dailyBudget}`} sub={`${usage.today.requests} requests`} />
        <Progress value={usage.limits.dailyBudget ? usage.today.cost / usage.limits.dailyBudget : 0} className="mb-3" />
        <Row label="This month" value={`${formatUsd(usage.month.cost)} of $${usage.limits.monthlyBudget}`} sub={`${usage.month.requests} requests`} />
        <Progress value={pct} color={color} className="mb-3" />
        <Button variant="secondary" size="sm" className="w-full" onClick={() => setUI({ settingsOpen: true, settingsTab: "budget" })}>
          <Activity /> Usage & budget controls
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function Row({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="mb-1 flex items-baseline justify-between">
      <span className="text-muted">{label}</span>
      <span className="tabular">
        {value} <span className="text-[11px] text-muted">· {sub}</span>
      </span>
    </div>
  );
}

function ProfileMenu() {
  const user = useStore((s) => s.user);
  const supa = useStore((s) => s.status?.supabase);
  const theme = useStore((s) => s.theme);
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Profile" data-testid="profile-menu">
          <span className={cn("grid size-6 place-items-center rounded-full border text-[11px] font-semibold", user ? "border-radar/50 bg-radar/15 text-radar" : "border-line bg-panel-2 text-muted")}>
            {user?.email?.[0]?.toUpperCase() ?? <User className="size-3.5" />}
          </span>
        </Button>
      </DropdownTrigger>
      <DropdownContent>
        <DropdownLabel>{user ? user.email : supa ? "Not signed in" : "Local profile (this browser)"}</DropdownLabel>
        <DropdownSeparator />
        {supa && !user && (
          <DropdownItem onSelect={() => setUI({ settingsOpen: true, settingsTab: "account" })}>
            <LogIn /> Sign in
          </DropdownItem>
        )}
        {!supa && (
          <DropdownItem onSelect={() => setUI({ settingsOpen: true, settingsTab: "account" })}>
            <User /> Account & sync setup
          </DropdownItem>
        )}
        {/* On phones these live here instead of the header */}
        <DropdownItem className="sm:hidden" onSelect={() => setUI({ pipelineOpen: true })} data-testid="menu-pipeline">
          <KanbanSquare /> Sales pipeline
        </DropdownItem>
        <DropdownItem className="sm:hidden" onSelect={() => set({ theme: theme === "dark" ? "light" : "dark" })} data-testid="menu-theme">
          {theme === "dark" ? <Sun /> : <Moon />} {theme === "dark" ? "Light mode" : "Dark mode"}
        </DropdownItem>
        <DropdownItem onSelect={() => setUI({ helpOpen: true })}>
          <HelpCircle /> Keyboard shortcuts
        </DropdownItem>
        {user && (
          <DropdownItem
            onSelect={async () => {
              await supabaseBrowser()?.auth.signOut();
              set({ user: null });
            }}
          >
            <LogOut /> Sign out
          </DropdownItem>
        )}
      </DropdownContent>
    </Dropdown>
  );
}
