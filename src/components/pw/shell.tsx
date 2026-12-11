"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { act, useAct } from "./act";
import { LiveProvider, useLive } from "./live";
import { ago, btn, cx } from "./ui";

export const PW_NAV: [string, string, string][] = [
  ["/workforce", "CEO Command Center", "◆"],
  ["/workforce/radar", "Opportunity Radar", "◎"],
  ["/workforce/hq", "Virtual Headquarters", "▦"],
  ["/workforce/agents", "Agent Workforce", "◉"],
  ["/workforce/fiverr", "Fiverr Operations", "F"],
  ["/workforce/upwork", "Upwork Operations", "U"],
  ["/workforce/direct", "Direct Client Operations", "D"],
  ["/workforce/projects", "Project Management", "▤"],
  ["/workforce/production", "Production Pipeline", "⇉"],
  ["/workforce/quality", "Quality Control", "✓"],
  ["/workforce/approvals", "Approval Center", "⚑"],
  ["/workforce/revenue", "Revenue Intelligence", "$"],
  ["/workforce/training", "Agent Training", "⌬"],
  ["/workforce/achievements", "Achievements", "★"],
  ["/workforce/integrations", "Integrations", "⇄"],
  ["/workforce/settings", "System Settings", "⚙"],
];
const active = (path: string, href: string) => (href === "/workforce" ? path === href : path === href || path.startsWith(`${href}/`));

function Brand() {
  return (
    <Link href="/workforce" className="flex min-w-0 items-center gap-2.5">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-pw-violet to-pw-cyan font-display text-[13px] font-bold text-black">PS</div>
      <div className="min-w-0 leading-tight">
        <div className="truncate font-display text-[13.5px] font-bold tracking-[0.08em]">PIXELSPUN WORKFORCE</div>
        <div className="truncate text-[9.5px] font-semibold tracking-[0.1em] text-pw-cyan">DIGITAL LABOR. REAL RESULTS.</div>
      </div>
    </Link>
  );
}

function Nav({ path }: { path: string }) {
  const { snap } = useLive();
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
      {PW_NAV.map(([href, label, icon]) => (
        <Link key={href} href={href} className={cx("flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px]", active(path, href) ? "bg-pw-violet/15 font-semibold text-pw-fg shadow-[inset_2px_0_0_#8b5cf6]" : "text-pw-muted hover:bg-pw-panel2 hover:text-pw-fg")}>
          <span className="grid w-4 place-items-center font-display text-[12px] text-pw-violet-hi">{icon}</span>
          <span className="truncate">{label}</span>
          {href === "/workforce/approvals" && !!snap?.pendingApprovals && <span className="ml-auto rounded-full bg-pw-amber px-1.5 text-[10px] font-bold text-black">{snap.pendingApprovals}</span>}
        </Link>
      ))}
      <div className="mt-3 border-t border-pw-line pt-3">
        <Link href="/store" className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-pw-muted hover:text-pw-fg"><span className="w-4 text-center text-pw-cyan">↗</span>PixelSpun.com storefront</Link>
        <Link href="/feed" className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12px] text-pw-muted/70 hover:text-pw-fg"><span className="w-4 text-center">←</span>Contract Atlas</Link>
      </div>
    </nav>
  );
}

function Bell() {
  const { snap } = useLive();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button aria-label="Notifications" onClick={() => setOpen(!open)} className="relative rounded-lg p-2 text-pw-muted hover:bg-pw-panel2 hover:text-pw-fg">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {!!snap?.unread && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-pw-violet px-1 text-[9px] font-bold text-white">{snap.unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,360px)] rounded-xl border border-pw-line bg-pw-panel p-2 shadow-2xl">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="font-display text-[12px] font-semibold uppercase tracking-wider">Notifications</span>
            <button className="text-[11px] text-pw-cyan" onClick={() => act("mark_read")}>Mark all read</button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {(snap?.notifications ?? []).length === 0 && <div className="px-2 py-6 text-center text-[12px] text-pw-muted">No notifications</div>}
            {snap?.notifications.map((n) => (
              <Link key={n.id} href={n.href ?? "#"} onClick={() => setOpen(false)} className={cx("block rounded-lg px-2 py-1.5 hover:bg-pw-panel2", !n.read && "bg-pw-violet/5")}>
                <div className="flex items-center gap-2 text-[12.5px] font-medium">{!n.read && <span className="h-1.5 w-1.5 rounded-full bg-pw-violet" />}{n.title}</div>
                <div className="truncate text-[11.5px] text-pw-muted">{n.body}</div>
                <div className="text-[10.5px] text-pw-muted/70">{ago(n.at)}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EmergencyStop() {
  const { snap } = useLive();
  const { run, busy } = useAct();
  const paused = !!snap?.globalPause;
  return (
    <button
      disabled={busy || !snap}
      onClick={() => {
        if (!paused && !confirm("EMERGENCY STOP: pause the entire workforce? Running tasks stop at their next checkpoint and no queued work starts.")) return;
        run("global_pause", { paused: !paused });
      }}
      className={cx(btn.base, paused ? "bg-pw-emerald text-black" : "bg-pw-red text-white", "uppercase tracking-wider")}
      title={paused ? "Resume the workforce" : "Pause all agents immediately"}
    >
      <span className={cx("h-2 w-2 rounded-full", paused ? "bg-black" : "bg-white")} style={{ animation: paused ? undefined : "pw-blink 1.4s infinite" }} />
      <span className="sm:hidden">{paused ? "Resume" : "Stop"}</span>
      <span className="hidden sm:inline">{paused ? "Resume" : "Emergency stop"}</span>
    </button>
  );
}

function Celebrations() {
  const { snap } = useLive();
  const [dismissed, setDismissed] = useState<string>("");
  const p = snap?.celebrations.promotions ?? [];
  const u = snap?.celebrations.upgrades ?? [];
  const key = [...p.map((x) => x.id), ...u.map((x) => x.id)].join(",");
  if (!key || key === dismissed) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" onClick={() => { setDismissed(key); act("ack_celebrations"); }}>
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} className="pointer-events-none absolute top-0 h-2.5 w-1.5 rounded-sm" style={{ left: `${(i * 37) % 100}%`, background: ["#8b5cf6", "#22d3ee", "#10b981", "#f59e0b"][i % 4], animation: `pw-confetti ${2 + (i % 5) * 0.4}s ${(i % 7) * 0.15}s ease-in forwards` }} />
      ))}
      <div className="pw-glow max-w-md rounded-2xl border border-pw-violet/50 bg-pw-panel p-6 text-center" style={{ animation: "pw-pop .6s ease-out" }}>
        <div className="font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-pw-cyan">{snap?.env === "demo" ? "Demonstration · " : ""}Verified progress</div>
        {u.map((x) => (
          <div key={x.id} className="mt-3">
            <div className="font-display text-[22px] font-bold">HQ upgraded: {x.name}</div>
            <div className="text-[12.5px] text-pw-muted">Level {x.level} unlocked at ${x.verifiedRevenueUsd.toLocaleString()} verified net revenue</div>
          </div>
        ))}
        {p.slice(0, 4).map((x) => (
          <div key={x.id} className="mt-3">
            <div className="font-display text-[18px] font-bold">{x.agentId} promoted to {x.rank}</div>
            <div className="text-[12.5px] text-pw-muted">Level {x.fromLevel} → {x.toLevel}</div>
          </div>
        ))}
        {p.length > 4 && <div className="mt-2 text-[12px] text-pw-muted">+{p.length - 4} more promotions</div>}
        <div className="mt-4 text-[11px] text-pw-muted">Tap anywhere to continue</div>
      </div>
    </div>
  );
}

function TopBar({ path }: { path: string }) {
  const { snap, connected } = useLive();
  const demo = snap?.env !== "live";
  useEffect(() => {
    document.querySelector("[data-pwnav] [aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [path]);
  return (
    <header className="sticky top-0 z-30 border-b border-pw-line bg-pw-bg/90 backdrop-blur">
      {demo && (
        <div className="border-b border-pw-amber/30 bg-pw-amber/10 px-3 py-1 text-center text-[11px] font-semibold uppercase tracking-[0.15em] text-pw-amber">
          Demonstration environment — sample data, simulated agent output, isolated from live operations
        </div>
      )}
      <div className="flex h-14 items-center gap-2 px-3">
        <div className="min-w-0 flex-1 lg:hidden"><Brand /></div>
        <div className="hidden min-w-0 flex-1 items-center gap-2 lg:flex">
          <span className={cx("rounded-md px-2 py-0.5 font-display text-[11px] font-bold tracking-widest", demo ? "bg-pw-amber/15 text-pw-amber" : "bg-pw-emerald/15 text-pw-emerald")}>{demo ? "DEMO" : "LIVE"}</span>
          <span className="rounded-md border border-pw-line px-2 py-0.5 text-[11px] uppercase tracking-wider text-pw-muted">{snap?.mode ?? "…"} mode</span>
          <span className="flex items-center gap-1.5 text-[11px] text-pw-muted" title="Realtime connection">
            <span className={cx("h-1.5 w-1.5 rounded-full", connected ? "bg-pw-emerald" : "bg-pw-muted")} />
            {connected ? "Realtime" : "Connecting"} · queue {snap ? snap.queue.queued + snap.queue.leased : "—"}
          </span>
        </div>
        {demo && <Link href="/workforce/settings#live" className={cx(btn.base, "hidden border border-pw-emerald/50 text-pw-emerald hover:bg-pw-emerald/10 lg:inline-flex")}>Enable live workforce</Link>}
        <EmergencyStop />
        <Bell />
      </div>
      <nav data-pwnav className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] lg:hidden" aria-label="Sections">
        {PW_NAV.map(([href, label]) => {
          const on = active(path, href);
          return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cx("shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px]", on ? "bg-pw-violet/20 font-semibold text-pw-fg" : "text-pw-muted")}>{label}</Link>;
        })}
      </nav>
    </header>
  );
}

export function WorkforceShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <LiveProvider>
      <div className="pw pw-grid-bg flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-pw-line bg-pw-panel/70 lg:flex">
          <div className="border-b border-pw-line px-4 py-3.5"><Brand /></div>
          <Nav path={path} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar path={path} />
          <main className="min-w-0 flex-1 p-3 sm:p-5">{children}</main>
        </div>
        <Celebrations />
      </div>
    </LiveProvider>
  );
}
