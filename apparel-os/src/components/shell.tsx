"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Command } from "cmdk";
import * as Dialog from "@radix-ui/react-dialog";
import { Bell, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Smartphone, Sun, X } from "lucide-react";
import { NAV } from "./nav";
import { cn, Kbd } from "./ui";
import { api, useApi } from "@/lib/client";
import { ago } from "@/lib/format";
import type { Notification } from "@/lib/types";

type NavData = { user: { name: string; role: string }; counts: Record<string, number> };

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [palette, setPalette] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const nav = useApi<NavData>("/api/nav", { refetchInterval: 10_000 });

  useEffect(() => setCollapsed(localStorage.getItem("gt-sidebar") === "1"), []);
  useEffect(() => setMobile(false), [pathname]);
  useEffect(() => {
    let g = false;
    let timer: ReturnType<typeof setTimeout>;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
        return;
      }
      if (t.closest("input,textarea,select,[contenteditable]")) return;
      if (e.key === "/" ) {
        e.preventDefault();
        setPalette(true);
      } else if (e.key === "g") {
        g = true;
        clearTimeout(timer);
        timer = setTimeout(() => (g = false), 900);
      } else if (g) {
        const item = NAV.find((n) => n.key === e.key);
        if (item) router.push(item.href);
        g = false;
      } else if (e.key === "[") toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);
  const toggle = () =>
    setCollapsed((v) => {
      localStorage.setItem("gt-sidebar", v ? "0" : "1");
      return !v;
    });

  const sidebar = (isMobile: boolean) => (
    <nav className="flex h-full flex-col">
      <div className={cn("flex h-14 items-center gap-2 px-3", collapsed && !isMobile && "justify-center")}>
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-fg">
          <svg viewBox="0 0 64 64" className="h-5 w-5" fill="currentColor"><path d="M20 18l8-4h8l8 4 8 6-5 7-5-3v22H22V28l-5 3-5-7z" /></svg>
        </div>
        {(!collapsed || isMobile) && (
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">Graphic Tee AI</div>
            <div className="text-[11px] text-muted">Operating system</div>
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 py-2 scrollbar-thin">
        {NAV.map((n) => {
          const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
          const count = "count" in n ? nav.data?.counts[n.count] : 0;
          return (
            <Link key={n.href} href={n.href} title={collapsed ? n.label : undefined} className={cn("group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors", active ? "bg-surface-2 font-medium text-fg" : "text-muted hover:bg-surface-2 hover:text-fg", collapsed && !isMobile && "justify-center px-0")}>
              <span className="relative">
                <n.icon className="h-4 w-4 shrink-0" />
                {collapsed && !isMobile && !!count && <span className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-warn" />}
              </span>
              {(!collapsed || isMobile) && <span className="flex-1 truncate">{n.label}</span>}
              {(!collapsed || isMobile) && !!count && <span className="rounded-md bg-amber-100 px-1.5 text-[10px] font-semibold tabular-nums text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">{count}</span>}
            </Link>
          );
        })}
      </div>
      <div className="space-y-0.5 border-t border-line p-2">
        <Link href="/review" className={cn("flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted hover:bg-surface-2 hover:text-fg", collapsed && !isMobile && "justify-center px-0")}>
          <Smartphone className="h-4 w-4" />
          {(!collapsed || isMobile) && "Mobile review"}
        </Link>
        {!isMobile && (
          <button onClick={toggle} className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted hover:bg-surface-2 hover:text-fg", collapsed && "justify-center px-0")}>
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && (
              <span className="flex flex-1 items-center justify-between">
                Collapse <Kbd>[</Kbd>
              </span>
            )}
          </button>
        )}
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-surface transition-[width] duration-200 lg:block", collapsed ? "w-[60px]" : "w-[244px]")}>{sidebar(false)}</aside>
      <Dialog.Root open={mobile} onOpenChange={setMobile}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 lg:hidden" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[270px] border-r border-line bg-surface lg:hidden">
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <Dialog.Description className="sr-only">Main navigation</Dialog.Description>
            {sidebar(true)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-bg/85 px-3 backdrop-blur md:px-5">
          <button className="rounded-md p-1.5 hover:bg-surface-2 lg:hidden" onClick={() => setMobile(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <button onClick={() => setPalette(true)} className="flex h-9 w-full max-w-md items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-muted hover:border-muted/40">
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">Search or run a command…</span>
            <Kbd>⌘K</Kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            {!!nav.data?.counts.running && <span className="mr-2 hidden items-center gap-1.5 text-xs text-muted sm:flex"><span className="h-2 w-2 animate-pulse rounded-full bg-info" />{nav.data.counts.running} agent task{nav.data.counts.running > 1 ? "s" : ""} running</span>}
            <ThemeToggle />
            <Notifications unread={nav.data?.counts.unread ?? 0} />
            <UserMenu name={nav.data?.user.name} role={nav.data?.user.role} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 animate-in px-3 py-5 md:px-6">{children}</main>
      </div>
      <Palette open={palette} onOpenChange={setPalette} />
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button
      aria-label="Toggle dark mode"
      className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        localStorage.setItem("gt-theme", next ? "dark" : "light");
        setDark(next);
      }}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

function UserMenu({ name, role }: { name?: string; role?: string }) {
  return (
    <div className="ml-1 flex items-center gap-2 border-l border-line pl-3">
      <div className="hidden text-right leading-tight sm:block">
        <div className="text-xs font-medium">{name ?? "…"}</div>
        <div className="text-[10px] capitalize text-muted">{role}</div>
      </div>
      <button
        aria-label="Sign out"
        title="Sign out"
        className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
        onClick={async () => {
          await api("/api/auth/logout", { method: "POST" });
          location.href = "/login";
        }}
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}

function Notifications({ unread }: { unread: number }) {
  const [open, setOpen] = useState(false);
  const q = useApi<{ notifications: Notification[] }>(open ? "/api/notifications" : null);
  return (
    <div className="relative">
      <button aria-label="Notifications" className="relative rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg" onClick={() => setOpen((v) => !v)}>
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute right-1 top-1 min-w-4 rounded-full bg-bad px-1 text-center text-[9px] font-bold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-50 mt-2 w-[min(92vw,400px)] overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <span className="text-sm font-semibold">Notifications</span>
                <div className="flex items-center gap-1">
                  <button className="text-xs text-info hover:underline" onClick={async () => { await api("/api/notifications", { body: { action: "read_all" } }); q.refetch(); }}>Mark all read</button>
                  <button onClick={() => setOpen(false)} className="rounded p-1 hover:bg-surface-2" aria-label="Close"><X className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <div className="max-h-[60vh] overflow-y-auto">
                {q.isLoading && <div className="p-4 text-sm text-muted">Loading…</div>}
                {q.data?.notifications.length === 0 && <div className="p-6 text-center text-sm text-muted">No notifications yet.</div>}
                {q.data?.notifications.map((n) => (
                  <div key={n.id} className={cn("border-b border-line px-3 py-2.5 last:border-0", !n.read && "bg-blue-50/50 dark:bg-blue-500/5")}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-medium">{n.title}</div>
                      <span className="shrink-0 text-[10px] text-muted">{ago(n.at)}</span>
                    </div>
                    <div className="mt-0.5 line-clamp-3 text-xs text-muted">{n.body}</div>
                    {n.links.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {n.links.map((l) => (
                          <a key={l.href + l.label} href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" onClick={() => api("/api/notifications", { body: { action: "read", id: n.id } })} className="text-xs font-medium text-info hover:underline">
                            {l.label} →
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function Palette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const designs = useApi<{ designs: { id: string; name: string; status: string }[] }>(open && q.length > 1 ? `/api/designs?q=${encodeURIComponent(q)}&limit=8` : null);
  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    onOpenChange(false);
    const { toast } = await import("sonner");
    try {
      await fn();
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-[14vh] z-50 w-[calc(100vw-24px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Dialog.Description className="sr-only">Search pages, designs and commands</Dialog.Description>
          <Command shouldFilter={true} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-muted">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search className="h-4 w-4 text-muted" />
              <Command.Input value={q} onValueChange={setQ} autoFocus placeholder="Type a page, design or command…" className="h-12 w-full bg-transparent text-sm outline-none" />
            </div>
            <Command.List className="max-h-[50vh] overflow-y-auto p-1.5">
              <Command.Empty className="p-6 text-center text-sm text-muted">No results.</Command.Empty>
              {!!designs.data?.designs.length && (
                <Command.Group heading="Designs">
                  {designs.data.designs.map((d) => (
                    <Item key={d.id} onSelect={() => go(`/designs/${d.id}`)} value={`${d.name} ${d.id}`}>
                      {d.name} <span className="ml-auto text-[11px] text-muted">{d.status.replace(/_/g, " ")}</span>
                    </Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Actions">
                <Item onSelect={() => go("/studio?generate=1")}>Generate designs…</Item>
                <Item onSelect={() => go("/approvals")}>Review pending approvals</Item>
                <Item onSelect={() => go("/review")}>Open mobile swipe review</Item>
                <Item onSelect={() => run(() => api("/api/trends", { body: { action: "scan" } }), "Trend scan queued")}>Run trend scan now</Item>
                <Item onSelect={() => run(() => api("/api/orders", { body: { action: "sync" } }), "Order sync queued")}>Sync orders now</Item>
                <Item onSelect={() => run(() => api("/api/agents", { body: { id: "coo", action: "run", kind: "coo.daily_cycle" } }), "COO daily cycle queued")}>Run COO daily cycle</Item>
                <Item onSelect={() => run(() => api("/api/tasks", { body: { action: "retry_failed" } }), "Failed tasks re-queued")}>Retry all failed tasks</Item>
              </Command.Group>
              <Command.Group heading="Go to">
                {NAV.map((n) => (
                  <Item key={n.href} onSelect={() => go(n.href)}>
                    <n.icon className="h-4 w-4 text-muted" /> {n.label}
                    <span className="ml-auto"><Kbd>g {n.key}</Kbd></span>
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function Item({ children, onSelect, value }: { children: React.ReactNode; onSelect: () => void; value?: string }) {
  return (
    <Command.Item value={value} onSelect={onSelect} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-surface-2">
      {children}
    </Command.Item>
  );
}
