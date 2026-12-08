"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Building2, Moon, RefreshCw, Search, Settings, Sun, Menu } from "lucide-react";
import { cn } from "./ui";

export const NAV = [
  ["/", "Command Center"],
  ["/feed", "Live Feed"],
  ["/radar", "Opportunity Radar"],
  ["/federal", "Federal Contracts"],
  ["/defense", "Defense Contracts"],
  ["/state", "State Contracts"],
  ["/municipal", "Municipal Contracts"],
  ["/corporate", "Corporate Contracts"],
  ["/subcontracting", "Subcontracting"],
  ["/awards", "Award Intelligence"],
  ["/suppliers", "Supplier Network"],
  ["/financial", "Financial Intelligence"],
  ["/proposals", "Proposal Studio"],
  ["/pipeline", "Acquisition Pipeline"],
  ["/operations", "Contract Operations"],
  ["/agents", "AI Agent Center"],
  ["/reports", "Reports"],
  ["/integrations", "Integrations"],
  ["/settings", "Settings"],
] as const;

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const path = usePathname();
  return (
    <aside className={cn("fixed inset-y-0 left-0 z-30 w-52 shrink-0 border-r border-line bg-panel transition-transform md:static md:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
      <div className="flex h-12 items-center gap-2 border-b border-line px-3">
        <div className="grid h-6 w-6 place-items-center rounded bg-accent text-[11px] font-bold text-white">CA</div>
        <div>
          <div className="text-[13px] font-semibold leading-tight">Contract Atlas</div>
          <div className="whitespace-nowrap text-[9px] uppercase tracking-wide text-muted">Discover · Analyze · Acquire</div>
        </div>
      </div>
      <nav className="overflow-y-auto p-1.5" style={{ maxHeight: "calc(100vh - 48px)" }}>
        {NAV.map(([href, label], i) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link key={href} href={href} onClick={onNavigate} className={cn("flex items-center gap-2 rounded px-2 py-1.5 text-[12.5px]", active ? "bg-accent/12 text-accent" : "text-muted hover:bg-panel-2 hover:text-fg")}>
              <span className="num w-4 text-right text-[10px] opacity-60">{i + 1}</span>
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

interface TopStatus {
  aiSpend: number;
  aiBudget: number;
  pendingApprovals: number;
  newFindings: number;
  profileName: string;
}

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<TopStatus | null>(null);
  const [dark, setDark] = useState(true);
  const [range, setRange] = useState("30");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    fetch("/api/status").then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => {});
    setRange(new URLSearchParams(window.location.search).get("range") ?? localStorage.getItem("ca-range") ?? "30");
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("ca-theme", next ? "dark" : "light");
  };
  const refresh = async () => {
    setRefreshing(true);
    router.refresh();
    const s = await fetch("/api/status").then((r) => r.json()).catch(() => null);
    setStatus(s);
    setRefreshing(false);
  };
  const setRangeAndGo = (v: string) => {
    setRange(v);
    localStorage.setItem("ca-range", v);
    const u = new URL(window.location.href);
    u.searchParams.set("range", v);
    router.push(u.pathname + u.search);
  };
  const budgetPct = status ? Math.min(100, (status.aiSpend / Math.max(1, status.aiBudget)) * 100) : 0;

  return (
    <header className="sticky top-0 z-20 flex h-11 items-center gap-2 border-b border-line bg-panel/95 px-3 backdrop-blur">
      <button className="md:hidden" onClick={onMenu} aria-label="Menu">
        <Menu size={16} />
      </button>
      <form
        className="flex max-w-md flex-1 items-center gap-1.5 rounded border border-line bg-panel-2 px-2 py-1"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/radar?q=${encodeURIComponent(q)}`);
        }}
      >
        <Search size={13} className="text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search opportunities, buyers, NAICS, solicitation #" className="w-full bg-transparent text-xs outline-none" />
      </form>
      <select value={range} onChange={(e) => setRangeAndGo(e.target.value)} className="rounded border border-line bg-panel-2 px-1.5 py-1 text-xs" title="Date range for discovery/deadline views">
        <option value="7">7 days</option>
        <option value="30">30 days</option>
        <option value="90">90 days</option>
        <option value="365">1 year</option>
      </select>
      <button onClick={refresh} className="rounded p-1.5 text-muted hover:text-fg" title="Refresh data">
        <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
      </button>
      <Link href="/agents" className="hidden items-center gap-1.5 rounded border border-line px-2 py-1 text-[11px] text-muted sm:flex" title="AI spend this month vs budget">
        AI ${status?.aiSpend.toFixed(2) ?? "0.00"} / ${status?.aiBudget ?? "—"}
        <span className="h-1 w-10 overflow-hidden rounded bg-panel-2">
          <span className={cn("block h-full", budgetPct > 85 ? "bg-neg" : budgetPct > 60 ? "bg-warn" : "bg-pos")} style={{ width: `${budgetPct}%` }} />
        </span>
      </Link>
      <Link href="/agents#approvals" className="relative rounded p-1.5 text-muted hover:text-fg" title="Approvals & new findings">
        <Bell size={14} />
        {!!status && status.pendingApprovals + status.newFindings > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-accent px-1 text-[9px] text-white">{status.pendingApprovals + status.newFindings}</span>}
      </Link>
      <Link href="/settings" className="hidden items-center gap-1 rounded px-1.5 py-1 text-[11px] text-muted hover:text-fg sm:flex" title="Company profile">
        <Building2 size={13} /> {status?.profileName ?? "Profile"}
      </Link>
      <button onClick={toggleTheme} className="rounded p-1.5 text-muted hover:text-fg" title="Toggle light/dark">
        {dark ? <Sun size={14} /> : <Moon size={14} />}
      </button>
      <Link href="/settings" className="rounded p-1.5 text-muted hover:text-fg" title="Settings">
        <Settings size={14} />
      </Link>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  if (path === "/login") return <>{children}</>;
  return (
    <div className="flex min-h-screen">
      <Sidebar open={open} onNavigate={() => setOpen(false)} />
      {open && <div className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setOpen(true)} />
        <main className="min-w-0 flex-1 p-3 md:p-4">{children}</main>
      </div>
    </div>
  );
}
