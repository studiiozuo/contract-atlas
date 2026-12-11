"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Bell, BarChart3, Building2, CheckSquare, Clapperboard, DollarSign, Gauge, LogOut, Plug, Radar, Send, Settings, Users, X, OctagonAlert, Menu,
} from "lucide-react";
import { api } from "./api";
import { Badge, Button, cn } from "./ui";

export const NAV = [
  { href: "/", label: "Command Center", icon: Gauge },
  { href: "/radar", label: "Campaign Radar", icon: Radar },
  { href: "/studio", label: "Production Studio", icon: Clapperboard },
  { href: "/agents", label: "Agent Workforce", icon: Users },
  { href: "/office", label: "Virtual Office", icon: Building2 },
  { href: "/approvals", label: "Approval Queue", icon: CheckSquare },
  { href: "/distribution", label: "Distribution", icon: Send },
  { href: "/revenue", label: "Revenue Center", icon: DollarSign },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/integrations", label: "Integration Hub", icon: Plug },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;
const MOBILE = [
  { href: "/", label: "HQ", icon: Gauge },
  { href: "/radar", label: "RADAR", icon: Radar },
  { href: "/studio", label: "STUDIO", icon: Clapperboard },
  { href: "/agents", label: "AGENTS", icon: Users },
  { href: "/revenue", label: "REVENUE", icon: DollarSign },
] as const;

interface Props {
  user: { name: string; email: string; role: string };
  org: { id: string; name: string; isDemo: boolean };
  orgs: { id: string; name: string }[];
  status: { emergency: boolean; workforce: "running" | "paused"; autonomy: string };
  unread: number;
  pendingApprovals: number;
  children: React.ReactNode;
}
interface Note { id: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }

const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export function Shell({ user, org, orgs, status, unread, pendingApprovals, children }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [notesOpen, setNotesOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [count, setCount] = useState(unread);

  const loadNotes = useCallback(async () => {
    const r = await api<{ notifications: Note[]; unread: number }>("/api/notifications").catch(() => null);
    if (r) {
      setNotes(r.notifications);
      setCount(r.unread);
    }
  }, []);
  useEffect(() => {
    const t = setInterval(loadNotes, 30_000);
    return () => clearInterval(t);
  }, [loadNotes]);
  useEffect(() => setMoreOpen(false), [path]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }
  async function switchOrg(id: string) {
    await api("/api/auth/switch-org", { method: "POST", json: { org_id: id } });
    router.refresh();
  }
  async function markRead() {
    await api("/api/notifications", { method: "POST", json: {} }).catch(() => {});
    loadNotes();
  }

  return (
    <div className="min-h-dvh lg:pl-60">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-panel-2 lg:flex">
        <Link href="/" className="block px-5 pb-4 pt-5">
          <div className="font-display text-xl font-bold tracking-tight">PIXEL<span className="text-accent">SPUN</span></div>
          <div className="num text-[9px] tracking-[0.28em] text-muted">TURN CONTENT INTO CAPITAL.</div>
        </Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition", active(path, href) ? "bg-accent/10 text-accent" : "text-muted hover:bg-panel hover:text-fg")}>
              <Icon size={16} aria-hidden />
              <span className="flex-1">{label}</span>
              {href === "/approvals" && pendingApprovals > 0 && <span className="num rounded bg-warn/20 px-1.5 text-[10px] text-warn">{pendingApprovals}</span>}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line p-3 text-xs">
          {orgs.length > 1 ? (
            <select aria-label="Organization" className="mb-2 w-full rounded-md border border-line bg-panel px-2 py-1.5 text-xs" value={org.id} onChange={(e) => switchOrg(e.target.value)}>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          ) : (
            <div className="mb-1 truncate font-medium">{org.name}</div>
          )}
          <div className="flex items-center justify-between text-muted">
            <span className="truncate" title={user.email}>{user.name} · {user.role}</span>
            <button onClick={logout} aria-label="Sign out" className="rounded p-1 hover:text-fg"><LogOut size={14} /></button>
          </div>
        </div>
      </aside>

      {/* top bar */}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur safe-t">
        <div className="flex h-12 items-center gap-2 px-4">
          <Link href="/" className="font-display text-base font-bold lg:hidden">PIXEL<span className="text-accent">SPUN</span></Link>
          <div className="ml-auto flex items-center gap-2">
            <Badge tone={status.emergency ? "red" : status.workforce === "running" ? "green" : "yellow"}>
              {status.emergency ? "Emergency stop" : status.workforce === "running" ? "Workforce running" : "Workforce paused"}
            </Badge>
            <Badge tone="gray" className="hidden sm:inline-flex">{status.autonomy.replace("_", "-")}</Badge>
            <button aria-label={`Notifications (${count} unread)`} onClick={() => { setNotesOpen((v) => !v); loadNotes(); }} className="relative rounded-lg p-2 text-muted hover:bg-panel hover:text-fg">
              <Bell size={18} />
              {count > 0 && <span className="num absolute -right-0.5 -top-0.5 rounded-full bg-err px-1 text-[9px] font-bold text-bg">{count > 99 ? "99+" : count}</span>}
            </button>
            <button aria-label="More" onClick={() => setMoreOpen(true)} className="rounded-lg p-2 text-muted hover:bg-panel hover:text-fg lg:hidden"><Menu size={18} /></button>
          </div>
        </div>
        {status.emergency && (
          <div className="flex items-center gap-2 border-t border-err/40 bg-err/15 px-4 py-1.5 text-xs text-err" role="alert">
            <OctagonAlert size={14} /> EMERGENCY STOP active — no processing or publishing tasks will start. Clear it from the Command Center.
          </div>
        )}
        {org.isDemo && <div className="border-t border-warn/40 bg-warn/10 px-4 py-1 text-center text-[11px] font-semibold tracking-wider text-warn">DEMONSTRATION WORKSPACE — SIMULATED DATA, NOT REAL WORK OR REVENUE</div>}
      </header>

      {notesOpen && (
        <div className="fixed right-2 top-14 z-40 w-[min(92vw,380px)] rounded-xl border border-line bg-panel shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={markRead}>Mark all read</Button>
              <button aria-label="Close" onClick={() => setNotesOpen(false)} className="p-1 text-muted"><X size={14} /></button>
            </div>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {notes.length === 0 && <li className="p-4 text-center text-xs text-muted">No notifications</li>}
            {notes.map((n) => (
              <li key={n.id} className={cn("border-b border-line/50 px-3 py-2 text-sm", !n.read_at && "bg-accent-2/5")}>
                <Link href={n.link ?? "#"} onClick={() => setNotesOpen(false)} className="block">
                  <div className="font-medium">{n.title}</div>
                  {n.body && <div className="text-xs text-muted">{n.body}</div>}
                  <div className="num mt-0.5 text-[10px] text-muted">{new Date(n.created_at).toLocaleString()}</div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* mobile "more" drawer */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-bg/80 backdrop-blur lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-panel p-4 safe-b" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-3 gap-2">
              {NAV.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className={cn("flex flex-col items-center gap-1 rounded-lg border border-line p-3 text-center text-[11px]", active(path, href) ? "text-accent" : "text-muted")}>
                  <Icon size={18} />{label}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-muted">
              <span>{user.name} · {org.name}</span>
              <Button size="sm" variant="ghost" onClick={logout}><LogOut size={14} /> Sign out</Button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-5 lg:px-8 lg:pb-10">{children}</main>

      {/* mobile bottom nav */}
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel-2/95 backdrop-blur safe-b lg:hidden">
        <div className="grid grid-cols-5">
          {MOBILE.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold tracking-wider", active(path, href) ? "text-accent" : "text-muted")}>
              <Icon size={20} aria-hidden />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
