"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Inbox, KanbanSquare, LayoutDashboard, Settings, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/approvals", label: "Approval queue", icon: Inbox, badge: "drafts" as const },
  { href: "/runs", label: "Agent runs", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Nav({ drafts }: { drafts: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {LINKS.map(({ href, label, icon: Icon, badge }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
              active && "bg-sidebar-accent font-medium text-foreground",
            )}
          >
            <Icon aria-hidden className={cn("size-4", active && "text-signal")} />
            <span className="flex-1">{label}</span>
            {badge && drafts > 0 && (
              <span className="tabular rounded-full bg-signal px-1.5 text-[11px] leading-5 font-semibold text-[#18181b]" aria-label={`${drafts} drafts waiting`}>
                {drafts}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
