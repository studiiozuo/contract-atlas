"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Radar, Building2, Banknote, Share2, Target, Users, Gauge, Lightbulb, Film, FileText, Send, KanbanSquare, LineChart, Bot, Database, Settings, Menu, X, LogOut,
} from "lucide-react";
import { LiveRefresh } from "./live";

export const NAV = [
  { href: "/", label: "Executive Command Center", short: "Command", icon: LayoutDashboard },
  { href: "/radar", label: "Global Lead Radar", short: "Radar", icon: Radar },
  { href: "/companies", label: "Company Intelligence", short: "Companies", icon: Building2 },
  { href: "/funding", label: "Funding Intelligence", short: "Funding", icon: Banknote },
  { href: "/social", label: "Social Media Intelligence", short: "Social", icon: Share2 },
  { href: "/intent", label: "Buying Intent Monitor", short: "Intent", icon: Target },
  { href: "/contacts", label: "Decision-Maker Database", short: "Contacts", icon: Users },
  { href: "/scoring", label: "Lead Scoring Center", short: "Scoring", icon: Gauge },
  { href: "/creative", label: "Creative Campaign Laboratory", short: "Creative", icon: Lightbulb },
  { href: "/portfolio", label: "Portfolio Library", short: "Portfolio", icon: Film },
  { href: "/proposals", label: "Proposal Generator", short: "Proposals", icon: FileText },
  { href: "/outreach", label: "Outreach Approval Center", short: "Outreach", icon: Send },
  { href: "/pipeline", label: "CRM Sales Pipeline", short: "Pipeline", icon: KanbanSquare },
  { href: "/revenue", label: "Revenue Analytics", short: "Revenue", icon: LineChart },
  { href: "/agents", label: "Agent Operations Center", short: "Agents", icon: Bot },
  { href: "/database", label: "Database Explorer", short: "Database", icon: Database },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings },
];
const TABBAR = ["/", "/radar", "/outreach", "/pipeline", "/agents"];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 p-2">
      {NAV.map((n, i) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        const Icon = n.icon;
        return (
          <Link key={n.href} href={n.href} onClick={onNavigate} className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13.5px] ${active ? "bg-blue-50 font-medium text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
            <span className="w-5 text-right text-[11px] text-slate-400 num">{i + 1}</span>
            <Icon size={16} className={active ? "text-blue-600" : "text-slate-400"} />
            <span className="truncate">{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  if (path === "/login" || path.startsWith("/unsubscribe")) return <>{children}</>;
  const current = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));
  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-panel lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <NavList />
        </div>
        <Footer />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-panel/95 px-4 backdrop-blur lg:hidden">
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="-ml-1 rounded-md p-1.5 text-slate-600 hover:bg-slate-100">
          <Menu size={20} />
        </button>
        <div className="min-w-0 flex-1 truncate text-[15px] font-semibold">{current?.label ?? "Studio Command Center"}</div>
        <LiveRefresh compact />
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal>
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-panel shadow-xl">
            <div className="flex items-center justify-between pr-2">
              <Brand />
              <button aria-label="Close menu" onClick={() => setOpen(false)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setOpen(false)} />
            </div>
            <Footer />
          </div>
        </div>
      )}
      <main className="px-4 pb-24 pt-4 lg:ml-64 lg:px-8 lg:pb-10 lg:pt-6">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-panel/95 backdrop-blur lg:hidden">
        {TABBAR.map((h) => {
          const n = NAV.find((x) => x.href === h)!;
          const Icon = n.icon;
          const active = h === "/" ? path === "/" : path.startsWith(h);
          return (
            <Link key={h} href={h} className={`flex flex-col items-center gap-0.5 py-2 text-[10.5px] ${active ? "text-blue-600" : "text-slate-500"}`}>
              <Icon size={19} />
              {n.short}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-4 py-4">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 text-[13px] font-bold text-white">SC</span>
      <span className="leading-tight">
        <span className="block text-[14px] font-semibold">Studio Command Center</span>
        <span className="block text-[11.5px] text-muted">Client acquisition OS</span>
      </span>
    </Link>
  );
}

function Footer() {
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[12px] text-muted">
      <LiveRefresh />
      <button
        className="flex items-center gap-1 hover:text-slate-900"
        onClick={async () => {
          await fetch("/api/auth", { method: "DELETE" });
          location.href = "/login";
        }}
      >
        <LogOut size={13} /> Sign out
      </button>
    </div>
  );
}
