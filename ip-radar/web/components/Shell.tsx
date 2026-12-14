"use client";
import clsx from "clsx";
import {
  Bot, Boxes, Clapperboard, Database, DollarSign, Film, Gauge, Radar, Scale, Settings, Shirt, TrendingUp, Trophy, Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useEvents } from "@/lib/events";
import { Toasts } from "./ui";

const NAV = [
  { href: "/", label: "Command Center", icon: Gauge },
  { href: "/discovery", label: "Discovery Radar", icon: Radar },
  { href: "/database", label: "IP Database", icon: Database },
  { href: "/rankings", label: "Franchise Rankings", icon: Trophy },
  { href: "/copyright", label: "Copyright Intelligence", icon: Scale },
  { href: "/trends", label: "Trend Intelligence", icon: TrendingUp },
  { href: "/characters", label: "Character Lab", icon: Users },
  { href: "/seasons", label: "Season Builder", icon: Film },
  { href: "/production", label: "Production Queue", icon: Clapperboard },
  { href: "/merchandise", label: "Merchandise Lab", icon: Shirt },
  { href: "/finance", label: "Revenue Forecasts", icon: DollarSign },
  { href: "/agents", label: "Agent Workforce", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { connected } = useEvents();
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-[228px] shrink-0 flex-col border-r border-line bg-[#0b0d0f]">
        <Link href="/" className="flex items-center gap-2.5 px-4 pt-5 pb-4">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full border border-radar/50">
            <span className="absolute inset-1 rounded-full border border-radar/25" />
            <span className="h-1.5 w-1.5 rounded-full bg-radar shadow-[0_0_8px_#3ddc84]" />
          </span>
          <span className="leading-tight">
            <span className="block text-[13px] font-semibold tracking-tight">Public Domain</span>
            <span className="block text-[11px] font-medium tracking-[0.18em] text-radar">IP RADAR</span>
          </span>
        </Link>
        <nav className="flex-1 overflow-y-auto px-2 pb-4">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={clsx(
                  "mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] transition-colors",
                  active ? "bg-radar/10 text-radar" : "text-ink-2 hover:bg-surface hover:text-ink",
                )}
              >
                <Icon size={15} />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line px-4 py-3 text-[11px] text-ink-3">
          <div className="flex items-center gap-1.5">
            <span className={clsx("h-1.5 w-1.5 rounded-full", connected ? "bg-radar" : "bg-crit")} />
            {connected ? "Live event stream" : "Backend offline"}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <Boxes size={11} /> Research ≠ legal advice
          </div>
        </div>
      </aside>
      <main className="grid-bg min-w-0 flex-1">{children}</main>
      <Toasts />
    </div>
  );
}
