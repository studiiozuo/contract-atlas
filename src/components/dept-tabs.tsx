"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "./ui";

type Dept = { name: string; count: number; subs: [string, number][] };
const n = (x: number) => x.toLocaleString("en-US");
const SHORT: Record<string, string> = {
  "Department of Defense": "Defense",
  "Department of Veterans Affairs": "Veterans Affairs",
  "Department of Homeland Security": "Homeland Security",
  "Department of Health and Human Services": "Health & Human Services",
  "Department of Agriculture": "Agriculture",
  "Department of the Interior": "Interior",
  "Department of Justice": "Justice",
  "Department of Transportation": "Transportation",
  "Department of Energy": "Energy",
  "Department of Commerce": "Commerce",
  "Department of State": "State Dept.",
  "Department of the Treasury": "Treasury",
  "General Services Administration": "GSA",
  "National Aeronautics and Space Administration": "NASA",
};
const short = (d: string) => SHORT[d] ?? d.replace(/^Department of (the )?/, "");

/**
 * Department tabs: the largest departments as tabs, each with a dropdown of its agencies and commands
 * (Army, Navy, DLA…), and a "More" dropdown for the rest.
 */
export function DeptTabs({ depts, dept, sub, total, onPick }: { depts: Dept[]; dept?: string; sub?: string; total: number; onPick: (dept?: string, sub?: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);

  // Keep the selected department visible as a tab even if it is small.
  const TABS = 6;
  let tabs = depts.slice(0, TABS);
  const sel = dept ? depts.find((d) => d.name === dept) ?? { name: dept, count: 0, subs: [] } : undefined;
  if (sel && !tabs.some((t) => t.name === sel.name)) tabs = [...tabs.slice(0, TABS - 1), sel];
  const more = depts.filter((d) => !tabs.some((t) => t.name === d.name));
  const pick = (d?: string, s?: string) => { setOpen(null); onPick(d, s); };

  const tabCls = (on: boolean) => cn("flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 px-3 py-2.5 text-[14px]", on ? "border-accent font-semibold text-accent" : "border-transparent text-muted hover:text-fg");

  return (
    <div ref={ref} className="-mx-1 flex flex-nowrap items-end gap-x-1 overflow-x-auto border-b border-line [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible" role="tablist" aria-label="Departments">
      <button role="tab" aria-selected={!dept} onClick={() => pick()} className={tabCls(!dept)}>
        All departments <span className="text-[11px] opacity-70">{n(total)}</span>
      </button>
      {tabs.map((d) => {
        const on = dept === d.name;
        return (
          <div key={d.name} className="relative shrink-0">
            <div className={tabCls(on)}>
              <button role="tab" aria-selected={on} onClick={() => pick(d.name)} title={d.name}>
                {short(d.name)} <span className="text-[11px] opacity-70">{n(d.count)}</span>
              </button>
              {d.subs.length > 0 && (
                <button aria-label={`Agencies in ${d.name}`} aria-expanded={open === d.name} onClick={() => setOpen(open === d.name ? null : d.name)} className="ml-0.5 rounded px-1 hover:bg-panel-2">
                  ▾
                </button>
              )}
            </div>
            {on && sub && <div className="absolute -bottom-0.5 left-3 right-3 h-0.5 bg-accent" />}
            {open === d.name && (
              <Menu>
                <Item on={on && !sub} onClick={() => pick(d.name)} label={`All of ${short(d.name)}`} count={d.count} />
                <div className="my-1 border-t border-line" />
                {d.subs.map(([s, c]) => <Item key={s} on={on && sub === s} onClick={() => pick(d.name, s)} label={s} count={c} />)}
              </Menu>
            )}
          </div>
        );
      })}
      {more.length > 0 && (
        <div className="relative shrink-0">
          <button aria-expanded={open === "__more"} onClick={() => setOpen(open === "__more" ? null : "__more")} className={tabCls(false)}>
            More departments ▾
          </button>
          {open === "__more" && (
            <Menu right>
              {more.map((d) => <Item key={d.name} on={dept === d.name} onClick={() => pick(d.name)} label={d.name} count={d.count} />)}
            </Menu>
          )}
        </div>
      )}
      {sub && (
        <span className="mb-1.5 ml-2 rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-[11.5px] text-accent">
          {sub} <button onClick={() => pick(dept)} aria-label="Show the whole department">✕</button>
        </span>
      )}
    </div>
  );
}

function Menu({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return <div role="menu" className={cn("fixed inset-x-3 bottom-3 z-30 max-h-[60vh] overflow-y-auto rounded-md border border-line bg-panel p-1 shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-1 sm:max-h-80 sm:w-72", right ? "sm:right-0" : "sm:left-0")}>{children}</div>;
}
function Item({ label, count, on, onClick }: { label: string; count: number; on: boolean; onClick: () => void }) {
  return (
    <button role="menuitem" onClick={onClick} className={cn("flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-[12.5px] hover:bg-panel-2", on && "text-accent")}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 text-[11px] text-muted">{n(count)}</span>
    </button>
  );
}
