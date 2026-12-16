"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Building2, Moon, RefreshCw, Search, Settings, Sun } from "lucide-react";
import { cn } from "./ui";

export const NAV = [
  ["/feed", "Live Feed"],
  ["/missions", "Missions"],
  ["/how-to-bid", "How to Bid"],
  ["/command", "Command Center"],
  ["/radar", "Opportunity Radar"],
  ["/federal", "Federal Contracts"],
  ["/defense", "Defense Contracts"],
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

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function Brand({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <Link href="/feed" className="flex min-w-0 items-center gap-2.5">
      <div className={cn("grid shrink-0 place-items-center rounded-lg bg-accent font-bold text-white", size === "lg" ? "h-9 w-9 text-sm" : "h-8 w-8 text-[13px]")}>CA</div>
      <div className="min-w-0">
        <div className="truncate text-[15px] font-semibold leading-tight">Contract Atlas</div>
        <div className="truncate text-[12px] text-muted">Discover. Analyze. Acquire.</div>
      </div>
    </Link>
  );
}

/** Desktop navigation (md and up). */
export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-panel md:flex">
      <div className="border-b border-line px-4 py-3.5"><Brand /></div>
      <nav className="flex-1 overflow-y-auto p-2">
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className={cn("block rounded-md px-3 py-2 text-[13.5px]", isActive(path, href) ? "bg-accent/12 font-medium text-accent" : "text-muted hover:bg-panel-2 hover:text-fg")}>
            {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

/** Phone navigation: one row of page tabs you swipe sideways; the current page scrolls into view. */
function MobileNav() {
  const path = usePathname();
  useEffect(() => {
    document.querySelector("[data-mnav] [aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [path]);
  return (
    <nav data-mnav className="-mx-3 flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] md:hidden" aria-label="Pages">
      {NAV.map(([href, label]) => {
        const on = isActive(path, href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn("shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-[14px]", on ? "bg-accent/15 font-medium text-accent" : "text-muted hover:text-fg")}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

interface TopStatus {
  aiSpend: number;
  aiBudget: number;
  pendingApprovals: number;
  newFindings: number;
  profileName: string;
}

export function TopBar() {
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
    <header className="sticky top-0 z-20 border-b border-line bg-panel/95 px-3 backdrop-blur">
      <div className="flex h-14 items-center gap-2 md:h-12">
        <div className="min-w-0 flex-1 md:hidden"><Brand /></div>
        <form
          className="hidden max-w-md flex-1 items-center gap-1.5 rounded-md border border-line bg-panel-2 px-2.5 py-1.5 md:flex"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/radar?q=${encodeURIComponent(q)}`);
          }}
        >
          <Search size={14} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search opportunities, buyers, NAICS, solicitation #" className="w-full bg-transparent text-[13px] outline-none" />
        </form>
        <select value={range} onChange={(e) => setRangeAndGo(e.target.value)} className="hidden rounded-md border border-line bg-panel-2 px-2 py-1.5 text-[13px] md:block" title="Date range for discovery/deadline views">
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
          <option value="365">1 year</option>
        </select>
        <button onClick={refresh} className="rounded-md p-2 text-muted hover:text-fg" title="Refresh data" aria-label="Refresh data">
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
        </button>
        <Link href="/agents" className="hidden items-center gap-1.5 rounded-md border border-line px-2 py-1.5 text-[12px] text-muted lg:flex" title="AI spend this month vs budget">
          AI ${status?.aiSpend.toFixed(2) ?? "0.00"} / ${status?.aiBudget ?? "—"}
          <span className="h-1 w-10 overflow-hidden rounded bg-panel-2">
            <span className={cn("block h-full", budgetPct > 85 ? "bg-neg" : budgetPct > 60 ? "bg-warn" : "bg-pos")} style={{ width: `${budgetPct}%` }} />
          </span>
        </Link>
        <Link href="/agents#approvals" className="relative rounded-md p-2 text-muted hover:text-fg" title="Approvals & new findings" aria-label="Approvals and new findings">
          <Bell size={16} />
          {!!status && status.pendingApprovals + status.newFindings > 0 && <span className="absolute right-0.5 top-0.5 rounded-full bg-accent px-1 text-[9px] text-white">{status.pendingApprovals + status.newFindings}</span>}
        </Link>
        <Link href="/settings" className="hidden items-center gap-1 rounded-md px-2 py-1.5 text-[12px] text-muted hover:text-fg lg:flex" title="Company profile">
          <Building2 size={14} /> {status?.profileName ?? "Profile"}
        </Link>
        <button onClick={toggleTheme} className="rounded-md p-2 text-muted hover:text-fg" title="Toggle light/dark" aria-label="Toggle light or dark">
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <Link href="/settings" className="hidden rounded-md p-2 text-muted hover:text-fg sm:block" title="Settings" aria-label="Settings">
          <Settings size={16} />
        </Link>
      </div>
      <MobileNav />
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  // The funding command center and login are full-screen apps with their own chrome.
  if (path === "/login" || path.startsWith("/funding")) return <>{children}</>;
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="min-w-0 flex-1 p-3 sm:p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
