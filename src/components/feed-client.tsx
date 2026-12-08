"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { AwardRecord } from "@/lib/types";
import { GROUPS, SECTORS, SIZE_LABEL, SOURCES, VALUE_BANDS, type Facets, type FeedItem, type FeedQuery } from "@/lib/feed-view";
import { Badge, Btn, Card, Empty, inputCls, cn } from "./ui";
import { api } from "./client-utils";
import { ago, date, daysUntil, money } from "@/lib/format";

const chip = (on: boolean) => cn("rounded border px-2 py-1 text-xs", on ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg");
const n = (x: number | undefined) => (x ?? 0).toLocaleString("en-US");

export function FeedClient(props: {
  items: FeedItem[];
  shown: number;
  totalStored: number;
  leadsTotal: number;
  matches: number;
  page: number;
  pages: number;
  facets: Facets;
  query: FeedQuery;
  fetchedAt?: string;
  days: string[];
  partial?: { fetched: number; total: number };
  error?: { message: string; explain: string; at?: string };
  hasProfile: boolean;
  awards: AwardRecord[];
  awardsError?: string;
  awardsBasis: string;
}) {
  const { items, query: f, facets } = props;
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(f.q);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [trackedNow, setTrackedNow] = useState<Record<string, boolean>>({});

  /** Change one or more filters; every change goes back to page 1. */
  function set(next: Partial<Record<string, string | undefined>>, keepPage = false) {
    const sp = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    if (!keepPage) sp.delete("page");
    const qs = sp.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: keepPage }));
  }

  // Debounced text filter.
  useEffect(() => {
    if (q === f.q) return;
    const t = setTimeout(() => set({ q: q.trim() || undefined }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const toggleType = (g: string) => {
    const cur = new Set(f.types);
    if (cur.has(g)) cur.delete(g);
    else cur.add(g);
    set({ type: [...cur].join(",") || undefined });
  };

  const toggleSrc = (x: string) => {
    const cur = new Set<string>(f.src);
    if (cur.has(x)) cur.delete(x);
    else cur.add(x);
    set({ src: [...cur].join(",") || undefined });
  };

  const active: [string, () => void][] = [];
  if (f.q) active.push([`“${f.q}”`, () => { setQ(""); set({ q: undefined }); }]);
  if (f.posted) active.push([f.posted === 1 ? "Posted today" : `Posted in last ${f.posted} days`, () => set({ posted: undefined })]);
  if (f.due) active.push([f.due === "none" ? "No deadline" : `Due within ${f.due} days`, () => set({ due: undefined })]);
  if (f.types.length) active.push([f.types.join(" / "), () => set({ type: undefined })]);
  if (f.cat) active.push([SECTORS[f.cat], () => set({ cat: undefined })]);
  if (f.kind) active.push([f.kind === "product" ? "Products" : "Services", () => set({ kind: undefined })]);
  if (f.value) active.push([VALUE_BANDS.find(([k]) => k === f.value)![1], () => set({ value: undefined })]);
  if (f.src.length) active.push([f.src.map((x) => SOURCES.find(([k]) => k === x)![1]).join(" / "), () => set({ src: undefined })]);
  if (f.agency) active.push([f.agency, () => set({ agency: undefined })]);
  if (f.level) active.push([f.level === "defense" ? "Defense" : "Civilian", () => set({ level: undefined })]);
  if (f.open) active.push(["Open for bids", () => set({ open: undefined })]);
  if (f.setaside) active.push(["Set-aside", () => set({ setaside: undefined })]);
  if (f.mine) active.push(["Matches my profile", () => set({ mine: undefined })]);

  async function findLeads() {
    setBusy("leads");
    setMsg("Researching state, city and commercial buyers… this takes 1–3 minutes.");
    const scouts = ["state-scout", "municipal-scout", "corporate-scout"];
    const results = await Promise.allSettled(scouts.map((agentId) => api<{ run: { status: string; output?: { added?: number } } }>("/api/agents/run", "POST", { agentId, task: "scan" })));
    const added = results.reduce((t, r) => t + (r.status === "fulfilled" ? r.value.run.output?.added ?? 0 : 0), 0);
    const failed = results.filter((r) => r.status === "rejected" || r.value.run.status !== "succeeded").length;
    setMsg(`Found ${added} new lead${added === 1 ? "" : "s"}${failed ? ` · ${failed} scout${failed === 1 ? "" : "s"} failed (see AI Agent Center)` : ""}`);
    setBusy("");
    router.refresh();
  }

  async function refresh() {
    setBusy("refresh");
    setMsg("");
    try {
      const r = await api<{ count: number; error?: string }>("/api/feed", "POST", { action: "refresh" });
      setMsg(r.error ? "" : `Refreshed: ${r.count.toLocaleString("en-US")} notices stored`);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Refresh failed");
    }
    setBusy("");
  }
  async function track(i: FeedItem) {
    setBusy(i.id);
    try {
      const r = await api<{ id: string }>("/api/feed", "POST", { action: "track", noticeId: i.id });
      setTrackedNow((t) => ({ ...t, [i.id]: true }));
      router.push(`/opportunities/${r.id}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not track");
    }
    setBusy("");
  }

  const stale = props.fetchedAt ? Date.now() - new Date(props.fetchedAt).getTime() > 20 * 60_000 : true;
  const oldest = props.days[props.days.length - 1];

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 text-xs">
          <span className={cn("h-2 w-2 rounded-full", props.error ? "bg-warn" : props.fetchedAt ? "bg-pos" : "bg-muted")} />
          {props.fetchedAt ? (
            <span suppressHydrationWarning>
              <b>{n(props.totalStored)}</b> notices posted on SAM.gov {oldest ? `since ${date(oldest)}` : ""} ({props.days.length} of 7 days collected) · updated {ago(props.fetchedAt)}
              {props.partial ? ` · last refresh got ${n(props.partial.fetched)} of ${n(props.partial.total)}` : ""}
            </span>
          ) : (
            <span>No feed loaded yet.</span>
          )}
          <span className="ml-auto flex items-center gap-2">
            {msg && <span className="text-muted">{msg}</span>}
            <Btn onClick={refresh} disabled={busy === "refresh" || !stale} title={stale ? "Fetch the newest notices (uses 1–2 SAM.gov requests)" : "Refreshed less than 20 minutes ago"}>
              {busy === "refresh" ? "Refreshing…" : "Refresh"}
            </Btn>
          </span>
        </div>

        {props.error && (
          <div className="rounded-md border border-warn/50 bg-warn/10 px-3 py-2 text-xs">
            <b>SAM.gov didn’t answer the last refresh.</b> {props.error.explain}
            <div suppressHydrationWarning className="mt-1 text-muted">Details: {props.error.message}{props.error.at ? ` · ${ago(props.error.at)}` : ""}</div>
          </div>
        )}

        <div className="space-y-2 rounded-md border border-line bg-panel p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles: promotional, shirts, printing, Texas…" className={cn(inputCls, "w-72")} aria-label="Search the feed" />
            <label className={cn("flex items-center gap-1 rounded border px-2 py-1", f.mine ? "border-accent text-accent" : "border-line")} title={props.hasProfile ? "NAICS code or capability keyword from your profile" : "Add NAICS codes or capabilities in Settings first"}>
              <input type="checkbox" checked={f.mine} onChange={(e) => set({ mine: e.target.checked ? "1" : undefined })} disabled={!props.hasProfile} /> Matches my profile ({n(props.matches)})
            </label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={f.open} onChange={(e) => set({ open: e.target.checked ? "1" : undefined })} /> Open for bids</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={f.setaside} onChange={(e) => set({ setaside: e.target.checked ? "1" : undefined })} /> Small-business set-aside</label>
            <select value={f.sort} onChange={(e) => set({ sort: e.target.value === "posted" ? undefined : e.target.value })} className={cn(inputCls, "ml-auto w-auto")} aria-label="Sort">
              <option value="posted">Newest first</option>
              <option value="due">Deadline soonest</option>
              <option value="value">Largest value</option>
            </select>
          </div>

          <Row label="Date">
            <select value={f.posted ?? ""} onChange={(e) => set({ posted: e.target.value || undefined })} className={cn(inputCls, "w-auto")} aria-label="Posted within">
              <option value="">Posted: any time (7 days)</option>
              <option value="1">Posted today</option>
              <option value="2">Posted since yesterday</option>
              <option value="3">Posted in last 3 days</option>
              <option value="7">Posted in last 7 days</option>
            </select>
            <select value={f.due ?? ""} onChange={(e) => set({ due: e.target.value || undefined })} className={cn(inputCls, "w-auto")} aria-label="Due within">
              <option value="">Deadline: any</option>
              <option value="7">Due within 7 days</option>
              <option value="14">Due within 14 days</option>
              <option value="30">Due within 30 days</option>
              <option value="60">Due within 60 days</option>
              <option value="none">No deadline listed</option>
            </select>
          </Row>

          <Row label="Source" hint="Federal notices come straight from SAM.gov. State, city & local and commercial items come from the research scouts (AI Agent Center) and are unverified leads until you confirm them on the buyer's site.">
            {SOURCES.map(([k, label]) => (
              <button key={k} onClick={() => toggleSrc(k)} className={chip(f.src.includes(k))}>
                {label} <span className="opacity-70">{n(facets.src[k])}</span>
              </button>
            ))}
          </Row>

          {props.leadsTotal === 0 && (
            <div className="ml-20 flex flex-wrap items-center gap-2 rounded border border-dashed border-line px-2 py-1.5 text-[11.5px] text-muted">
              No state, city or commercial leads yet. SAM.gov only covers the federal government; these come from the research scouts, which run on a schedule.
              <Btn onClick={findLeads} disabled={busy === "leads"} title="Runs the State, Municipal and Corporate scouts now (uses Anthropic credits)">{busy === "leads" ? "Researching…" : "Find leads now"}</Btn>
            </div>
          )}

          <Row label="Value" hint="A stated value where the notice gives one; otherwise the typical federal award in the same NAICS category over the last 12 months (USAspending). A guide to scale, not the value of the notice.">
            {VALUE_BANDS.map(([k, label]) => (
              <button key={k} onClick={() => set({ value: f.value === k ? undefined : k })} className={chip(f.value === k)}>
                {label} <span className="opacity-70">{n(facets.value[k])}</span>
              </button>
            ))}
          </Row>

          <Row label="Opportunity">
            {GROUPS.map((g) => (
              <button key={g} onClick={() => toggleType(g)} className={chip(f.types.includes(g))}>
                {g} <span className="opacity-70">{n(facets.type[g])}</span>
              </button>
            ))}
            <select value={f.level ?? ""} onChange={(e) => set({ level: e.target.value || undefined })} className={cn(inputCls, "w-auto")} aria-label="Buyer">
              <option value="">Civilian + defense</option>
              <option value="civil">Civilian agencies</option>
              <option value="defense">Defense only</option>
            </select>
            <select value={f.agency ?? ""} onChange={(e) => set({ agency: e.target.value || undefined })} className={cn(inputCls, "w-auto max-w-64")} aria-label="Agency">
              <option value="">All agencies</option>
              {f.agency && !facets.agency.some(([a]) => a === f.agency) && <option value={f.agency}>{f.agency} (0)</option>}
              {facets.agency.map(([a, c]) => (
                <option key={a} value={a}>{a} ({n(c)})</option>
              ))}
            </select>
          </Row>

          <Row label="Category">
            <button onClick={() => set({ kind: f.kind === "product" ? undefined : "product" })} className={chip(f.kind === "product")} title="Goods: product service code starts with a digit">
              Products <span className="opacity-70">{n(facets.kind.product)}</span>
            </button>
            <button onClick={() => set({ kind: f.kind === "service" ? undefined : "service" })} className={chip(f.kind === "service")} title="Services: product service code starts with a letter">
              Services <span className="opacity-70">{n(facets.kind.service)}</span>
            </button>
            <select value={f.cat ?? ""} onChange={(e) => set({ cat: e.target.value || undefined })} className={cn(inputCls, "w-auto")} aria-label="Industry (NAICS sector)">
              <option value="">All industries</option>
              {Object.entries(SECTORS)
                .sort((a, b) => (facets.cat[b[0]] ?? 0) - (facets.cat[a[0]] ?? 0))
                .map(([k, v]) => (
                  <option key={k} value={k}>{v} ({n(facets.cat[k])})</option>
                ))}
            </select>
          </Row>

          {active.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 border-t border-line pt-2">
              {active.map(([label, clear]) => (
                <button key={label} onClick={clear} className="rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-[11px] text-accent" title="Remove this filter">
                  {label} ✕
                </button>
              ))}
              <button onClick={() => { setQ(""); startTransition(() => router.replace(pathname)); }} className="ml-1 text-[11px] text-muted underline">Clear all</button>
            </div>
          )}
        </div>

        {!props.hasProfile && (
          <p className="text-xs text-muted">
            Tip: add NAICS codes and capability keywords in <Link href="/settings" className="text-accent">Settings</Link> to highlight the notices that fit your business.
          </p>
        )}

        <div className={cn("flex items-center text-xs text-muted", pending && "opacity-60")}>
          <span>{n(props.shown)} match{props.shown === 1 ? "" : "es"}{props.pages > 1 ? ` · page ${props.page} of ${props.pages}` : ""}</span>
          {pending && <span className="ml-2">Updating…</span>}
        </div>
        {items.length === 0 ? (
          <Empty>
            {props.totalStored === 0
              ? props.error
                ? "No notices yet: SAM.gov hasn’t answered (see above)."
                : "No notices loaded yet. Press Refresh."
              : "Nothing matches these filters. Remove a filter above, or press “Clear all”."}
          </Empty>
        ) : (
          <ul className={cn("space-y-1.5", pending && "opacity-60")}>
            <li className="hidden grid-cols-[minmax(0,1fr)_140px_120px_130px] gap-x-4 px-4 text-[10.5px] font-medium uppercase tracking-wide text-muted md:grid">
              <span>Opportunity</span>
              <span title="Stated value, or the typical past award in the same category">Value</span>
              <span>Deadline</span>
              <span />
            </li>
            {items.map((i) => {
              const d = daysUntil(i.deadline);
              const isTracked = i.tracked || trackedNow[i.id];
              return (
                <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-md border border-line bg-panel px-4 py-3 md:grid-cols-[minmax(0,1fr)_140px_120px_130px]">
                  <div className="min-w-0">
                    <a href={i.url} target={i.url.startsWith("/") ? undefined : "_blank"} rel="noreferrer" className="text-[14.5px] font-semibold leading-snug hover:text-accent">{i.title}</a>
                    <div className="mt-0.5 text-[12.5px] text-fg/80">
                      {i.agency}{i.office ? ` · ${i.office}` : ""}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-muted">
                      {[SOURCES.find(([k]) => k === i.source)?.[1], i.group, i.sector ? SECTORS[i.sector] : undefined, i.kind, i.place].filter(Boolean).join(" · ")}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px]">
                      {i.lead === "lead" && <Badge tone="warn" title="Found by web research. Confirm on the buyer's site before acting.">Unverified lead</Badge>}
                      {i.lead === "supplier_program" && <Badge title="A registration program, not an open contract">Supplier program</Badge>}
                      {i.setAside && <Badge tone="warn">{i.setAside.replace(/\s*\(FAR[^)]*\)/, "")}</Badge>}
                      {i.match.length > 0 && <Badge tone="pos">Fits you: {i.match.join(", ")}</Badge>}
                      {i.restricted && <Badge tone="neg">Restricted: no AI</Badge>}
                    </div>
                  </div>

                  <div className="text-right md:text-left" title={i.value?.note}>
                    <div className="text-[10.5px] uppercase tracking-wide text-muted">{i.value?.basis === "typical" ? "Typical award" : "Value"}</div>
                    {i.value ? (
                      <>
                        <div className="text-lg font-semibold leading-tight">{i.value.basis === "typical" ? "≈ " : ""}{money(i.value.amount, true)}</div>
                        {i.value.low !== undefined && i.value.high !== undefined && <div className="text-[11px] text-muted">{money(i.value.low, true)}–{money(i.value.high, true)}</div>}
                      </>
                    ) : (
                      <div className="text-sm text-muted">Not published</div>
                    )}
                    {i.size !== "unknown" && <div className="mt-0.5 text-[10.5px] text-muted" title={i.sizeWhy}>{SIZE_LABEL[i.size]}</div>}
                  </div>

                  <div className="col-span-2 flex items-baseline gap-3 md:col-span-1 md:block">
                    <div className="text-[10.5px] uppercase tracking-wide text-muted">Due</div>
                    {i.deadline ? (
                      <div suppressHydrationWarning>
                        <div className={cn("font-semibold", d !== null && d >= 0 && d <= 7 ? "text-warn" : "")}>{date(i.deadline)}</div>
                        <div className="text-[11px] text-muted">{d === null ? "" : d < 0 ? "passed" : d === 0 ? "today" : `${d} day${d === 1 ? "" : "s"} left`}</div>
                      </div>
                    ) : (
                      <div className="text-sm text-muted">No date</div>
                    )}
                    <div className="text-[11px] text-muted md:mt-1">{d !== null && d < 0 ? "Closed" : i.lead ? "Check source" : i.open ? "Open for bids" : i.group === "Pre-solicitation" || i.group === "Sources sought" ? "Not yet open" : "Status not stated"} · posted {date(i.posted)}</div>
                  </div>

                  <div className="col-span-2 flex items-center justify-end md:col-span-1 md:items-start">
                    {isTracked ? (
                      <Link href={`/opportunities/${i.oppId}`} className="rounded border border-accent/50 px-3 py-1.5 text-xs text-accent hover:bg-accent/10">Open in Atlas →</Link>
                    ) : (
                      <Btn variant="primary" onClick={() => track(i)} disabled={busy === i.id}>{busy === i.id ? "Adding…" : "Track & score"}</Btn>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {props.pages > 1 && (
          <div className="flex items-center justify-center gap-2 text-xs">
            <Btn onClick={() => set({ page: String(props.page - 1) }, true)} disabled={props.page <= 1 || pending}>← Newer</Btn>
            <span className="text-muted">Page {props.page} of {props.pages}</span>
            <Btn onClick={() => set({ page: String(props.page + 1) }, true)} disabled={props.page >= props.pages || pending}>More →</Btn>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <Card title="Recently awarded contracts" dense>
          <div className="px-3 pt-2 text-[11px] text-muted">USAspending, last 90 days, {props.awardsBasis}. These are completed awards (who won and for how much), not open bids. Agencies report with a delay.</div>
          {props.awardsError && <div className="px-3 pt-1 text-[11px] text-warn">USAspending didn’t answer: {props.awardsError.slice(0, 160)}</div>}
          {props.awards.length ? (
            <ul className="max-h-[70vh] overflow-y-auto">
              {props.awards.map((a) => (
                <li key={a.id} className="border-b border-line/60 px-3 py-2 text-xs">
                  <a href={a.sourceUrl} target="_blank" rel="noreferrer" className="font-medium hover:text-accent">{a.recipient}</a>
                  <span className="float-right font-medium">{money(a.amount, true)}</span>
                  <div className="text-muted">{a.agency}{a.subAgency && a.subAgency !== a.agency ? ` · ${a.subAgency}` : ""}</div>
                  {a.description && <div className="line-clamp-2 text-[11px] text-muted">{a.description}</div>}
                  <div className="text-[10.5px] text-muted">{date(a.startDate)}{a.naics ? ` · NAICS ${a.naics}` : ""}</div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-3"><Empty>{props.awardsError ? "No award data right now." : "No recent awards found for this filter."}</Empty></div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted" title={hint}>
        {label}
        {hint && <span className="ml-0.5 cursor-help">ⓘ</span>}
      </span>
      {children}
    </div>
  );
}
