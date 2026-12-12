"use client";
import Link from "next/link";
import { submitVia, whoCanBid } from "@/lib/bid-guide";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { AwardRecord } from "@/lib/types";
import { SECTORS, SOURCES, VALUE_BANDS, type Facets, type FeedItem, type FeedQuery } from "@/lib/feed-view";
import { Badge, Btn, Card, Empty, inputCls, cn } from "./ui";
import { DeptTabs } from "./dept-tabs";
import { api } from "./client-utils";
import { ago, date, daysUntil, money } from "@/lib/format";

const chip = (on: boolean) => cn("rounded border px-2 py-1 text-xs", on ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg");
const n = (x: number | undefined) => (x ?? 0).toLocaleString("en-US");

export function FeedClient(props: {
  items: FeedItem[];
  shown: number;
  listed: number;
  totalStored: number;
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [found, setFound] = useState<Record<string, StatedLookup>>({});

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

  const toggleSrc = (x: string) => {
    const cur = new Set<string>(f.src);
    if (cur.has(x)) cur.delete(x);
    else cur.add(x);
    set({ src: [...cur].join(",") || undefined });
  };

  const nFilters = [f.posted, f.due, f.value, f.kind, f.cat, f.mine, f.setaside].filter(Boolean).length;
  const active: [string, () => void][] = [];
  if (f.q) active.push([`“${f.q}”`, () => { setQ(""); set({ q: undefined }); }]);
  if (f.posted) active.push([f.posted === 1 ? "Posted today" : `Posted in last ${f.posted} days`, () => set({ posted: undefined })]);
  if (f.due) active.push([f.due === "none" ? "No deadline" : `Due within ${f.due} days`, () => set({ due: undefined })]);
  if (f.cat) active.push([SECTORS[f.cat], () => set({ cat: undefined })]);
  if (f.kind) active.push([f.kind === "product" ? "Products" : "Services", () => set({ kind: undefined })]);
  if (f.value) active.push([VALUE_BANDS.find(([k]) => k === f.value)![1], () => set({ value: undefined })]);
  if (f.src.length) active.push([f.src.map((x) => SOURCES.find(([k]) => k === x)![1]).join(" / "), () => set({ src: undefined })]);

  if (f.agency) active.push([f.agency, () => set({ agency: undefined })]);
  if (f.dept) active.push([f.sub ? `${f.dept} › ${f.sub}` : f.dept, () => set({ dept: undefined, sub: undefined })]);
  if (f.setaside) active.push(["Set-aside", () => set({ setaside: undefined })]);
  if (f.mine) active.push(["Matches my profile", () => set({ mine: undefined })]);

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

  /** Read the notice text on SAM.gov (one request, saved) and look for a value the agency states. */
  async function checkValue(i: FeedItem) {
    setBusy(`v:${i.id}`);
    try {
      const r = await api<StatedLookup>("/api/feed", "POST", { action: "value", noticeId: i.id });
      setFound((f) => ({ ...f, [i.id]: r }));
    } catch (e) {
      setFound((f) => ({ ...f, [i.id]: { error: e instanceof Error ? e.message : "Couldn’t check the notice" } }));
    }
    setBusy("");
  }

  const stale = props.fetchedAt ? Date.now() - new Date(props.fetchedAt).getTime() > 20 * 60_000 : true;
  const oldest = props.days[props.days.length - 1];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5 rounded-lg border border-line bg-panel px-3 py-2 text-[13px]">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", props.error ? "bg-warn" : props.fetchedAt ? "bg-pos" : "bg-muted")} />
          {props.fetchedAt ? (
            <span suppressHydrationWarning className="min-w-0 text-muted">
              <b className="text-fg">{n(props.totalStored)}</b> everyday-supply contracts open on SAM.gov, posted {oldest ? `since ${date(oldest)}` : "recently"} · updated {ago(props.fetchedAt)}
              <span className="hidden sm:inline"> · {props.days.length} of 7 days collected</span>
              {props.partial ? ` · last refresh got ${n(props.partial.fetched)} of ${n(props.partial.total)}` : ""}
            </span>
          ) : (
            <span>No feed loaded yet.</span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {msg && <span className="hidden text-muted sm:inline">{msg}</span>}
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

        <DeptTabs depts={facets.dept} dept={f.dept} sub={f.sub} total={facets.dept.reduce((t, d) => t + d.count, 0)} onPick={(dept, sub) => set({ dept, sub })} />

        <div className="space-y-3 rounded-lg border border-line bg-panel p-3 text-[13px] sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, places, keywords…" className={cn(inputCls, "min-w-[150px] flex-1 sm:max-w-sm")} aria-label="Search the feed" />
            <button onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen} className={cn("shrink-0 rounded-md border bg-panel-2 px-3 py-1.5 text-base font-medium sm:hidden", nFilters ? "border-accent text-accent" : "border-line")}>
              Filters{nFilters ? ` (${nFilters})` : ""} {filtersOpen ? "▴" : "▾"}
            </button>
            <select value={f.sort} onChange={(e) => set({ sort: e.target.value === "posted" ? undefined : e.target.value })} className={cn(inputCls, "w-auto flex-1 sm:ml-auto sm:flex-none")} aria-label="Sort">
              <option value="posted">Newest first</option>
              <option value="due">Deadline soonest</option>
              <option value="value">Largest value</option>
            </select>
          </div>

          <div className={cn("space-y-3", !filtersOpen && "hidden sm:block")}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <label className={cn("flex items-center gap-1 whitespace-nowrap rounded border px-2 py-1", f.mine ? "border-accent text-accent" : "border-line")} title={props.hasProfile ? "NAICS code or capability keyword from your profile" : "Add NAICS codes or capabilities in Settings first"}>
              <input type="checkbox" checked={f.mine} onChange={(e) => set({ mine: e.target.checked ? "1" : undefined })} disabled={!props.hasProfile} /> Matches my profile ({n(props.matches)})
            </label>
            <label className="flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={f.setaside} onChange={(e) => set({ setaside: e.target.checked ? "1" : undefined })} /> Small-business set-aside</label>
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

          <Row label="Value" hint="A stated value where the notice gives one; otherwise the typical federal award in the same NAICS category over the last 12 months (USAspending). A guide to scale, not the value of the notice.">
            {VALUE_BANDS.map(([k, label]) => (
              <button key={k} onClick={() => set({ value: f.value === k ? undefined : k })} className={chip(f.value === k)}>
                {label} <span className="opacity-70">{n(facets.value[k])}</span>
              </button>
            ))}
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
          </div>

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

        <div className={cn("flex items-center gap-3 text-[13px] text-muted", pending && "opacity-60")}>
          <span>
            {props.shown === 0 ? "0 matches" : `Showing ${n((props.page - 1) * f.per + 1)}–${n(Math.min(props.page * f.per, props.listed))} of ${n(props.listed)}`}
            {props.shown > props.listed ? ` (first ${n(props.listed)} of ${n(props.shown)} matches)` : props.shown ? ` match${props.shown === 1 ? "" : "es"}` : ""}
          </span>
          <label className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap">
            Per page
            <select value={f.per} onChange={(e) => set({ per: e.target.value === "50" ? undefined : e.target.value })} className={cn(inputCls, "w-auto")} aria-label="Contracts per page">
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </label>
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
          <ul className={cn("space-y-2", pending && "opacity-60")}>
            {items.map((i) => {
              const d = daysUntil(i.deadline);
              const soon = d !== null && d >= 0 && d <= 7;
              const isTracked = i.tracked || trackedNow[i.id];
              const external = !i.url.startsWith("/");
              const typical = i.value?.basis === "typical";
              const look = found[i.id];
              const stated = look && "amount" in look ? { amount: look.amount, low: look.low, high: look.high, note: `From the notice text: ${look.quote}` } : i.value?.basis === "stated" ? i.value : undefined;
              const checked = i.valueChecked || (look !== undefined && !("error" in look));
              const contact = i.contacts?.[0];
              return (
                <li key={i.id} className="grid gap-3 rounded-lg border border-line bg-panel p-3.5 md:grid-cols-[minmax(0,1fr)_300px] md:gap-x-6 md:px-5 md:py-4">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span className="truncate text-[12px] font-semibold uppercase tracking-wide text-accent">{shortDept(i.dept ?? (i.defense ? "Department of Defense" : i.agency))}</span>
                      <span className="shrink-0 text-[12.5px]">Posted {date(i.posted)}</span>
                    </div>
                    <a href={i.url} target={external ? "_blank" : undefined} rel="noreferrer" className="mt-1 block text-[16px] font-semibold leading-snug hover:text-accent">{i.title}</a>
                    <div className="mt-0.5 truncate text-[13.5px] text-muted" title={`${i.agency}${i.office ? ` · ${i.office}` : ""}`}>
                      {i.agency}{i.office ? ` · ${i.office}` : ""}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px]">
                      {i.setAside ? <Badge tone="warn" title={i.setAside}>{shortSetAside(i.setAside)}</Badge> : <Badge>Open to all</Badge>}
                      {i.match.length > 0 && <Badge tone="pos" title={`Matches your profile: ${i.match.join(", ")}`}>Fits you</Badge>}
                      {i.restricted && <Badge tone="neg">Restricted: no AI</Badge>}
                    </div>
                    <div className="mt-2 text-[12.5px] text-muted">{[i.sector ? SECTORS[i.sector] : undefined, i.place].filter(Boolean).join(" · ")}</div>
                    <div className="mt-2 grid gap-0.5 text-[12.5px]">
                      <div><span className="text-muted">Who can bid: </span>{whoCanBid(i.setAside)}</div>
                      <div><span className="text-muted">How to submit: </span>{submitVia(i)}</div>
                    </div>
                    {contact && (
                      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-panel-2 px-3 py-2 text-[13px]" title={contact.note}>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Contact</span>
                        {contact.name && <span className="font-medium">{contact.name}{contact.title ? <span className="font-normal text-muted">, {contact.title}</span> : null}</span>}
                        {contact.email && <a href={`mailto:${contact.email}`} className="break-all text-accent hover:underline">{contact.email}</a>}
                        {contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="whitespace-nowrap text-accent hover:underline">{contact.phone}</a>}
                        {!contact.name && contact.note && <span className="w-full text-[12px] text-muted">{contact.note}</span>}
                        {(i.contacts?.length ?? 0) > 1 && <span className="text-[12px] text-muted" title={i.contacts!.slice(1).map((c) => [c.name, c.email, c.phone].filter(Boolean).join(" · ")).join("\n")}>+{i.contacts!.length - 1} more</span>}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 self-start overflow-hidden rounded-md border border-line">
                    <div className="min-w-0 px-3 py-2" title={stated?.note}>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">{stated ? "Stated value" : "Value"}</div>
                      {stated ? (
                        <>
                          <div className="text-[21px] font-semibold leading-tight">{stated.low !== undefined && stated.high !== undefined ? `${money(stated.low, true)}–${money(stated.high, true)}` : money(stated.amount, true)}</div>
                          <div className="text-[11px] text-muted">{stated.note.startsWith("From the notice") ? "from the notice ⓘ" : "stated on SAM.gov"}</div>
                        </>
                      ) : (
                        <>
                          <div className="mt-0.5 text-[15px] font-semibold text-muted">Not stated</div>
                          {look && "error" in look ? (
                            <div className="text-[11px] text-warn">{look.error}</div>
                          ) : checked ? (
                            <div className="text-[11px] text-muted">no amount in the notice text</div>
                          ) : i.descUrl ? (
                            <button onClick={() => checkValue(i)} disabled={busy === `v:${i.id}`} className="mt-0.5 text-left text-[12px] font-medium text-accent hover:underline disabled:opacity-60" title="Reads the notice text on SAM.gov for a stated value or budget. Uses 1 SAM.gov request; the result is saved.">
                              {busy === `v:${i.id}` ? "Checking…" : "Check notice for value"}
                            </button>
                          ) : null}
                          {typical && i.value && <div className="mt-0.5 text-[11px] text-muted" title={i.value.note}>Past awards ≈ {money(i.value.amount, true)}</div>}
                        </>
                      )}
                    </div>
                    <div className="min-w-0 border-l border-line px-3 py-2" suppressHydrationWarning>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Due</div>
                      {i.deadline ? (
                        <>
                          <div className={cn("mt-0.5 text-[16px] font-semibold", soon && "text-warn")}>{date(i.deadline)}</div>
                          <div className={cn("text-[11px]", soon ? "text-warn" : "text-muted")}>{d === null ? "" : d < 0 ? "passed" : d === 0 ? "today" : `${d} day${d === 1 ? "" : "s"} left`}</div>
                        </>
                      ) : (
                        <div className="mt-1 text-sm text-muted">No date</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5 md:col-span-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]">
                      {external && (
                        <a href={i.url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline" title={i.solNumber ? `Solicitation ${i.solNumber} on SAM.gov` : "The original notice on SAM.gov"}>
                          View on SAM.gov ↗
                        </a>
                      )}
                      {typical && !stated && (
                        <a href="https://www.usaspending.gov/search" target="_blank" rel="noreferrer" className="hidden text-muted hover:text-accent hover:underline sm:inline" title="“Past awards” is the median of federal awards in this NAICS category over the last 12 months, from USAspending.gov. It is not the value of this notice.">
                          Past awards: USAspending ↗
                        </a>
                      )}
                      <Link href={/^[0-9a-f]{32}$/i.test(i.id) ? `/how-to-bid?notice=${i.id}` : "/how-to-bid"} className="font-medium text-accent hover:underline">How to bid</Link>
                      {i.solNumber && <span className="hidden truncate text-[11px] text-muted md:inline">#{i.solNumber}</span>}
                    </div>
                    {isTracked ? (
                      <Link href={`/opportunities/${i.oppId}`} className="shrink-0 whitespace-nowrap rounded border border-accent/50 px-3 py-1.5 text-xs text-accent hover:bg-accent/10">Open in Atlas →</Link>
                    ) : (
                      <Btn variant="primary" onClick={() => track(i)} disabled={busy === i.id}>{busy === i.id ? "Adding…" : "Track & score"}</Btn>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {props.pages > 1 && <Pager page={props.page} pages={props.pages} disabled={pending} go={(p) => set({ page: p === 1 ? undefined : String(p) }, true)} />}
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

/** Numbered pages: first, last, and two either side of the current one, with gaps as "…". */
function Pager({ page, pages, go, disabled }: { page: number; pages: number; go: (p: number) => void; disabled?: boolean }) {
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const btn = "min-w-9 rounded border px-2.5 py-1.5 text-xs disabled:opacity-40";
  return (
    <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="Pages">
      <button className={cn(btn, "border-line")} onClick={() => go(page - 1)} disabled={disabled || page <= 1}>← Prev</button>
      {nums.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - nums[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <button className={cn(btn, p === page ? "border-accent bg-accent/10 font-semibold text-accent" : "border-line")} aria-current={p === page ? "page" : undefined} onClick={() => go(p)} disabled={disabled || p === page}>{p}</button>
        </span>
      ))}
      <button className={cn(btn, "border-line")} onClick={() => go(page + 1)} disabled={disabled || page >= pages}>Next →</button>
    </nav>
  );
}

const SHORT_DEPT: Record<string, string> = {
  "Department of Defense": "Defense",
  "Department of Veterans Affairs": "Veterans Affairs",
  "Department of Homeland Security": "Homeland Security",
  "Department of Health and Human Services": "Health & Human Services",
  "General Services Administration": "GSA",
};
function shortDept(d: string) {
  return SHORT_DEPT[d] ?? d.replace(/^Department of (the )?/, "");
}

/** Set-aside names on SAM.gov are long; the full text stays in the tooltip. */
function shortSetAside(x: string) {
  if (/veteran/i.test(x)) return "SDVOSB set-aside";
  if (/8\(a\)/i.test(x)) return "8(a) set-aside";
  if (/women/i.test(x)) return "WOSB set-aside";
  if (/hubzone/i.test(x)) return "HUBZone set-aside";
  if (/total small business|small business/i.test(x)) return "Small business set-aside";
  return x.replace(/\s*\(FAR[^)]*\)/, "");
}

type StatedLookup = { amount: number; low?: number; high?: number; quote: string } | { none: true } | { error: string };
