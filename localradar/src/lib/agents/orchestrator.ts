"use client";
/**
 * Agent runtime. Every agent state shown in the headquarters is set here, at the moment
 * the corresponding real work starts, progresses, waits, fails or finishes.
 */
import { toast } from "sonner";
import { agent, emptyScan, get, log, set, type PendingApproval, type ScanState } from "../store/store";
import { categorize, customCategory, getCategory, type Category } from "../categories";
import { haversine, metersToMiles, milesToMeters, planTiles, type Tile } from "../geo";
import { demoDetails, generateDemoTile } from "../demo";
import { priceOf } from "../pricing";
import { scoreBusiness } from "../scoring";
import type { Business, BusinessDetails, Filters, LatLng, SearchParams, WebsiteCheck } from "../types";
import type { Plan } from "../commander/schema";
import { snapRadius } from "../commander/schema";
import { api, ApiError, sleep } from "./api";
import { archive } from "./archivist";

type Req = { kind: "nearby"; cat: Category; tile: Tile } | { kind: "text"; cat: Category; query: string };

let controller: AbortController | null = null;
const uid = () => Math.random().toString(36).slice(2, 10);

/* ───────────────────────── planning ───────────────────────── */

export function planRequests(params: SearchParams, maxPerScan: number): Req[] {
  const cats: Category[] = [
    ...params.categoryIds.map((id) => getCategory(id)).filter((c): c is Category => !!c),
    ...params.customKeywords.map(customCategory),
  ];
  const typeCats = cats.filter((c) => c.method === "type");
  const textCats = cats.filter((c) => c.method === "text");
  const radiusM = milesToMeters(params.radiusMiles);
  const reqs: Req[] = [];
  const textCount = textCats.length + (params.textQuery ? 1 : 0);
  const perCat = typeCats.length ? Math.floor(Math.max(1, maxPerScan - textCount) / typeCats.length) : 0;
  const tiles = planTiles(params.center, radiusM, perCat);
  for (const tile of tiles) for (const cat of typeCats) reqs.push({ kind: "nearby", cat, tile });
  for (const cat of textCats) reqs.push({ kind: "text", cat, query: cat.text });
  if (params.textQuery) reqs.push({ kind: "text", cat: customCategory(params.textQuery), query: params.textQuery });
  return reqs;
}

async function estimateCost(reqs: Req[]) {
  const s = get();
  const nearby = reqs.filter((r) => r.kind === "nearby").length;
  const text = reqs.length - nearby;
  if (s.mode === "live") {
    return api<{ cost: number; needsApproval: boolean; reason?: string; overBy: number }>("/api/scan/estimate", { body: { nearby, text, level: s.fieldLevel } });
  }
  const lvl = s.fieldLevel === "contact" ? "enterprise" : "pro";
  return { cost: nearby * priceOf(`nearby.${lvl}`) + text * priceOf(`text.${lvl}`), needsApproval: false, overBy: 0 };
}

/** Prepare a scan. Commander scans (and anything over budget or over the per-scan
 * request cap) wait for approval; manual scans within budget run immediately. */
export async function requestScan(params: SearchParams, opts: { origin: "manual" | "commander" | "area"; plan?: Plan; filters?: Partial<Filters> }) {
  const s = get();
  if (s.scan.status === "running") {
    toast.message("A scan is already running", { description: "Cancel it first or wait for it to finish." });
    return;
  }
  if (!params.categoryIds.length && !params.customKeywords.length && !params.textQuery) {
    toast.error("Choose at least one category or keyword before scanning.");
    return;
  }
  if (s.mode === "live" && !s.status?.places) {
    toast.error("Live mode needs GOOGLE_PLACES_API_KEY", { description: "Add it to .env.local or switch to demo mode in Settings." });
    agent("commander", { state: "failed", task: "Google Places key missing" });
    log("commander", "Live scan blocked: GOOGLE_PLACES_API_KEY is not configured.", "error");
    return;
  }
  agent("commander", { state: "analyzing", task: "Planning scan & checking budget", progress: 0.3 });
  const max = s.usage?.limits.maxRequestsPerScan ?? 6;
  const reqs = planRequests(params, max);
  let est;
  try {
    est = await estimateCost(reqs);
  } catch (e) {
    agent("commander", { state: "failed", task: "Budget estimate failed" });
    log("commander", `Could not estimate cost: ${(e as Error).message}`, "error");
    toast.error((e as Error).message);
    return;
  }
  const overCap = reqs.length > max;
  const tiles = new Set(reqs.filter((r) => r.kind === "nearby").map((r) => (r as { tile: Tile }).tile.index)).size;
  const notes = [
    `${reqs.length} request${reqs.length === 1 ? "" : "s"}: ${tiles ? `${tiles} sub-area${tiles === 1 ? "" : "s"} × ${reqs.filter((r) => r.kind === "nearby").length / Math.max(1, tiles)} type search(es)` : "no type searches"}${reqs.some((r) => r.kind === "text") ? `, ${reqs.filter((r) => r.kind === "text").length} text search(es)` : ""}.`,
    "Each Google request returns at most 20 places, so results are a sample, not a census.",
  ];
  if (overCap) notes.push(`Exceeds your max ${max} requests per scan.`);
  if (s.mode === "demo") notes.push("Demo mode: synthetic data, no API calls, cost shown is a simulated estimate.");
  const pending: PendingApproval = {
    id: uid(),
    title: opts.origin === "commander" ? "COMMANDER interpreted your instruction" : opts.origin === "area" ? "Search this map area" : "Start scan",
    plan: opts.plan,
    params,
    filters: opts.filters,
    requests: reqs.length,
    estimatedCost: est.cost,
    needsBudgetApproval: est.needsApproval || overCap,
    reason: [est.reason, overCap ? `exceeds max requests per scan (${max})` : ""].filter(Boolean).join("; ") || undefined,
    overBy: est.overBy,
    notes,
  };
  if (opts.origin === "commander" || pending.needsBudgetApproval) {
    set({ pending, scan: { ...emptyScan(), status: "awaiting_approval", mode: s.mode, params } });
    agent("commander", { state: "waiting_approval", task: pending.needsBudgetApproval ? "Approval needed: over budget" : "Awaiting your go-ahead", progress: 0.5 });
    log("commander", `Plan ready: ${reqs.length} request(s), est. $${est.cost.toFixed(3)}${pending.reason ? ` — ${pending.reason}` : ""}. Waiting for approval.`, pending.needsBudgetApproval ? "warn" : "info");
    return;
  }
  await execute(pending, null);
}

export async function approvePending() {
  const p = get().pending;
  if (!p) return;
  let token: string | null = null;
  if (p.needsBudgetApproval && get().mode === "live") {
    try {
      token = (await api<{ token: string }>("/api/scan/approve", { body: { maxOverUsd: Math.max(p.overBy, p.estimatedCost) } })).token;
    } catch (e) {
      toast.error((e as Error).message);
      return;
    }
  }
  log("commander", p.needsBudgetApproval ? "You approved a scan above the configured budget." : "You approved the scan.", p.needsBudgetApproval ? "warn" : "info");
  set({ pending: null });
  if (p.filters) set((s) => ({ filters: { ...s.filters, ...p.filters } }));
  await execute(p, token);
}

export function rejectPending() {
  const p = get().pending;
  set({ pending: null, scan: { ...get().scan, status: "cancelled" } });
  agent("commander", { state: "idle", task: "Standing by", progress: 0 });
  if (p) log("commander", "Scan cancelled before any requests were made.");
}

export function cancelScan() {
  controller?.abort();
}

/* ───────────────────────── execution ───────────────────────── */

function patchScan(p: Partial<ScanState>) {
  set((s) => ({ scan: { ...s.scan, ...p } }));
}

async function execute(p: PendingApproval, approval: string | null) {
  const s = get();
  const params = p.params;
  const max = s.usage?.limits.maxRequestsPerScan ?? 6;
  const reqs = planRequests(params, p.needsBudgetApproval ? Math.max(max, p.requests) : max);
  const scanId = `scan-${uid()}`;
  const radiusM = milesToMeters(params.radiusMiles);
  controller = new AbortController();
  const signal = controller.signal;
  const mode = s.mode;
  set({
    params,
    mapCenter: params.center,
    businesses: [],
    newIds: {},
    selectedId: null,
    detailOpen: false,
    scan: {
      ...emptyScan(),
      id: scanId,
      status: "running",
      mode,
      params,
      tilesTotal: reqs.length,
      requestsPlanned: reqs.length,
      estimatedCost: p.estimatedCost,
      startedAt: Date.now(),
    },
  });
  agent("commander", { state: "completed", task: `Dispatched SCOUT · ${reqs.length} request(s)`, complete: true });
  log("commander", `Scan ${scanId} started around ${params.locationLabel}, ${params.radiusMiles} mi, ${mode === "demo" ? "DEMO data" : "live Google data"}.`);
  agent("scout", { state: "searching", task: `Sweeping ${params.locationLabel}`, progress: 0 });

  const seen = new Set<string>();
  const fallbackText = new Set<string>();
  let stopped: string | null = null;

  for (let i = 0; i < reqs.length; i++) {
    if (signal.aborted) {
      stopped = "Cancelled by you";
      break;
    }
    let r = reqs[i];
    if (r.kind === "nearby" && fallbackText.has(r.cat.id)) continue;
    const area = r.kind === "nearby" ? r.tile : { center: params.center, radiusM };
    patchScan({ activeTile: { center: area.center, radiusM: area.radiusM } });
    agent("scout", { state: "searching", task: `${r.kind === "nearby" ? `Sector ${r.tile.index + 1}` : "Text search"} · ${r.cat.label}`, progress: i / reqs.length });

    let found: Business[] = [];
    let capped = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (mode === "demo") {
          await sleep(320 + ((i * 97) % 380), signal);
          found = generateDemoTile({ center: area.center, radiusM: area.radiusM, categoryId: r.cat.id, tileIndex: r.kind === "nearby" ? r.tile.index : 99, scanId });
          capped = found.length >= 20;
        } else if (r.kind === "nearby") {
          const res = await api<{ places: Business[]; cached: boolean; capped: boolean }>("/api/places/nearby", {
            body: { center: r.tile.center, radiusM: Math.round(r.tile.radiusM), includedTypes: r.cat.types, level: s.fieldLevel, scanId },
            approval,
            signal,
          });
          found = res.places;
          capped = res.capped;
          if (res.cached) patchScan({ cachedHits: get().scan.cachedHits + 1 });
        } else {
          const res = await api<{ places: Business[]; cached: boolean }>("/api/places/text", {
            body: { query: r.query, center: params.center, radiusM: Math.round(radiusM), level: s.fieldLevel, scanId },
            approval,
            signal,
          });
          found = res.places;
          capped = found.length >= 20;
          if (res.cached) patchScan({ cachedHits: get().scan.cachedHits + 1 });
        }
        break;
      } catch (e) {
        if ((e as Error).name === "AbortError") {
          stopped = "Cancelled by you";
          break;
        }
        if (e instanceof ApiError && e.status === 429 && attempt < 2) {
          agent("scout", { state: "rate_limited", task: `Rate limited — retrying in ${2 * (attempt + 1)} s` });
          log("scout", `Rate limited by ${e.code === "rate_limited" ? "Google" : "the server"}; backing off.`, "warn");
          await sleep(2000 * (attempt + 1), signal).catch(() => {});
          agent("scout", { state: "searching" });
          continue;
        }
        if (e instanceof ApiError && e.code === "invalid_argument" && r.kind === "nearby") {
          // Type not accepted by Google → scoped text search for this category instead.
          fallbackText.add(r.cat.id);
          const msg = `${r.cat.label}: place type not accepted (${e.message.slice(0, 80)}); switched to text search.`;
          patchScan({ fallbacks: [...get().scan.fallbacks, msg] });
          log("atlas", msg, "warn");
          r = { kind: "text", cat: r.cat, query: r.cat.text };
          reqs.push(r);
          patchScan({ tilesTotal: reqs.length });
          break;
        }
        if (e instanceof ApiError && e.code === "budget") stopped = "Budget limit reached — approve more spend or raise the budget in Settings";
        else if (e instanceof ApiError && (e.code === "auth" || e.code === "not_configured" || e.code === "unauthorized")) stopped = e.message;
        else {
          patchScan({ errors: [...get().scan.errors, `${r.cat.label}: ${(e as Error).message}`] });
          log("scout", `Request failed for ${r.cat.label}: ${(e as Error).message}`, "error");
        }
        break;
      }
    }
    if (stopped) break;

    patchScan({ requestsMade: get().scan.requestsMade + 1, tilesDone: i + 1, cappedRequests: get().scan.cappedRequests + (capped ? 1 : 0) });
    // SCOUT: remove duplicates within this scan and anything outside the search circle.
    const fresh: Business[] = [];
    let dup = 0;
    let outside = 0;
    for (const b of found) {
      if (seen.has(b.id)) {
        dup++;
        continue;
      }
      const d = haversine(params.center, b.location);
      if (d > radiusM * 1.02) {
        outside++;
        continue;
      }
      seen.add(b.id);
      fresh.push({ ...b, distanceM: d, categoryId: r.cat.id, scanId });
    }
    const now = Date.now();
    set((st) => ({
      businesses: [...st.businesses, ...fresh],
      newIds: { ...st.newIds, ...Object.fromEntries(fresh.map((b) => [b.id, now])) },
      scan: { ...st.scan, duplicatesDropped: st.scan.duplicatesDropped + dup, outsideRadiusDropped: st.scan.outsideRadiusDropped + outside },
    }));
    if (fresh.length) log("scout", `${r.cat.label}: +${fresh.length} new${dup ? `, ${dup} duplicate(s) skipped` : ""}${capped ? " (20-result cap hit)" : ""}.`);
  }

  patchScan({ activeTile: undefined });
  if (stopped) {
    agent("scout", { state: stopped.startsWith("Cancelled") ? "idle" : "failed", task: stopped });
    log("scout", `Scan stopped: ${stopped}. Partial results kept.`, "warn");
    if (!stopped.startsWith("Cancelled")) toast.error(stopped);
  } else {
    agent("scout", { state: "completed", task: `${get().businesses.length} listings returned`, complete: true });
  }

  await postProcess(scanId, stopped);
}

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

async function postProcess(scanId: string, stopped: string | null) {
  const all = get().businesses;
  // ATLAS — categorisation
  agent("atlas", { state: "analyzing", task: `Classifying ${all.length} listings`, progress: 0 });
  let ambiguous = 0;
  const out: Business[] = [];
  for (let i = 0; i < all.length; i++) {
    const b = all[i];
    if (b.categoryId?.startsWith("custom:") || b.source === "demo") out.push(b);
    else {
      const c = categorize(b.types, b.primaryType, b.categoryId);
      if (c.ambiguous) ambiguous++;
      out.push({ ...b, categoryId: c.id ?? b.categoryId });
    }
    if (i % 40 === 39) {
      agent("atlas", { progress: i / all.length });
      await frame();
    }
  }
  set({ businesses: out });
  const cats = new Set(out.map((b) => b.categoryId)).size;
  agent("atlas", { state: "completed", task: `${cats} categories · ${ambiguous} ambiguous`, complete: true });
  log("atlas", `Organised ${out.length} listings into ${cats} categories${ambiguous ? `; ${ambiguous} have types that don't cleanly match the search category` : ""}.`);

  // HUNTER — opportunity signals
  agent("hunter", { state: "analyzing", task: "Scanning for opportunity signals", progress: 0.5 });
  await frame();
  const noSite = out.filter((b) => b.websiteState === "not_listed").length;
  const phone = out.filter((b) => b.phoneState === "listed").length;
  agent("hunter", { state: "completed", task: `${noSite} without a listed website`, complete: true });
  log("hunter", `${noSite} listing(s) have no website listed on Google (not confirmed absent); ${phone} list a public phone.`);

  // ANALYST — scoring summary (display-time only)
  agent("analyst", { state: "analyzing", task: "Scoring opportunities", progress: 0.5 });
  await frame();
  const st = get();
  const camp = st.pixelspun ? st.campaigns.find((c) => c.id === st.activeCampaignId) ?? null : null;
  const high = out.filter((b) => scoreBusiness(b, { campaign: camp, stage: st.refs[b.id]?.stage, check: b.website ? st.checks[b.website] : undefined }).score >= 80).length;
  agent("analyst", { state: "completed", task: `${high} high-priority`, complete: true });
  log("analyst", `${high} listing(s) score 80+ on the transparent criteria${camp ? ` for campaign "${camp.name}"` : ""}.`);

  // ARCHIVIST — history, task record, retention
  agent("archivist", { state: "analyzing", task: "Recording task history", progress: 0.5 });
  const scan = get().scan;
  const summary = buildSummary(out.length, scan, stopped);
  set((s) => ({
    scan: { ...s.scan, status: stopped && !stopped.startsWith("Cancelled") ? "failed" : stopped ? "cancelled" : "done", finishedAt: Date.now(), summary },
    history: [{ at: new Date().toISOString(), label: s.params.locationLabel, params: s.params, results: out.length, mode: s.mode }, ...s.history].slice(0, 25),
  }));
  const purged = await archive({ scanId, summary, results: out.length, requests: scan.requestsMade });
  agent("archivist", { state: "completed", task: `Task logged${purged ? ` · ${purged} expired note(s) purged` : ""}`, complete: true });
  log("archivist", `Task ${scanId} logged. Duplicates removed: ${scan.duplicatesDropped}. Google listing content is held in memory only.`);

  agent("commander", { state: "completed", task: "Scan complete", complete: true });
  log("commander", summary, stopped ? "warn" : "success");
  refreshUsage();
}

function buildSummary(n: number, scan: ScanState, stopped: string | null): string {
  const parts = [`${n} business${n === 1 ? "" : "es"} returned from ${scan.requestsMade} request${scan.requestsMade === 1 ? "" : "s"}${scan.mode === "demo" ? " (demo data)" : ""}.`];
  if (scan.cappedRequests) parts.push(`${scan.cappedRequests} request(s) hit Google's 20-result limit — more businesses likely exist there; narrow the radius or categories for better coverage.`);
  else parts.push("Results reflect what Google returned for these searches; they are not a complete list of every business in the area.");
  if (scan.outsideRadiusDropped) parts.push(`${scan.outsideRadiusDropped} text-search result(s) outside the radius were excluded.`);
  if (scan.fallbacks.length) parts.push(`${scan.fallbacks.length} category fallback(s) to text search.`);
  if (scan.errors.length) parts.push(`${scan.errors.length} request(s) failed.`);
  if (stopped) parts.push(`Stopped early: ${stopped}.`);
  return parts.join(" ");
}

/* ───────────────────────── on-demand work ───────────────────────── */

export async function refreshUsage() {
  try {
    const status = await api<{ usage: import("../types").UsageSnapshot } & import("../store/store").Status>("/api/status");
    const { usage, ...rest } = status;
    set({ usage, status: rest });
  } catch {
    /* offline */
  }
}

const detailsInFlight = new Map<string, Promise<BusinessDetails | null>>();

/** On-demand Place Details. Concurrent calls for the same place share one request. */
export function loadDetails(b: Business, approval?: string | null): Promise<BusinessDetails | null> {
  const s = get();
  if (s.details[b.id]) return Promise.resolve(s.details[b.id]);
  const pending = detailsInFlight.get(b.id);
  if (pending) return pending;
  const p = fetchDetails(b, approval).finally(() => detailsInFlight.delete(b.id));
  detailsInFlight.set(b.id, p);
  return p;
}

async function fetchDetails(b: Business, approval?: string | null): Promise<BusinessDetails | null> {
  agent("analyst", { state: "searching", task: `Loading details · ${b.name}`, progress: 0.4 });
  try {
    let d: BusinessDetails;
    if (b.source === "demo") {
      await sleep(250);
      d = demoDetails(b);
    } else {
      d = (await api<{ details: BusinessDetails }>(`/api/places/details?id=${encodeURIComponent(b.id)}`, { approval })).details;
    }
    set((st) => ({ details: { ...st.details, [b.id]: d } }));
    agent("analyst", { state: "completed", task: `Details loaded · ${b.name}`, complete: true });
    log("analyst", `Loaded place details for ${b.name}${b.source === "demo" ? " (demo)" : ""}.`);
    refreshUsage();
    return d;
  } catch (e) {
    const budget = e instanceof ApiError && e.code === "budget";
    agent("analyst", { state: budget ? "waiting_approval" : e instanceof ApiError && e.status === 429 ? "rate_limited" : "failed", task: budget ? "Details need budget approval" : "Details failed" });
    log("analyst", `Details for ${b.name} failed: ${(e as Error).message}`, "error");
    throw e;
  }
}

export async function approveAndLoadDetails(b: Business) {
  const { token } = await api<{ token: string }>("/api/scan/approve", { body: { maxOverUsd: priceOf("details.enterprise") } });
  log("commander", `You approved a details request above budget for ${b.name}.`, "warn");
  return loadDetails(b, token);
}

export async function checkWebsite(b: Business): Promise<WebsiteCheck | null> {
  if (!b.website) return null;
  agent("hunter", { state: "searching", task: `Checking website · ${b.name}`, progress: 0.4 });
  try {
    const c = await api<WebsiteCheck>("/api/website-check", { body: { url: b.website } });
    set((s) => ({ checks: { ...s.checks, [b.website!]: c } }));
    agent("hunter", { state: "completed", task: `Website ${c.reachable ? "reachable" : "unreachable"}`, complete: true });
    log("hunter", `Independent website check for ${b.name}: ${c.reachable ? `HTTP ${c.status}, ${c.https ? "HTTPS" : "no HTTPS"}, ${c.hasViewport ? "mobile tag" : "no mobile tag"}` : c.error}${c.source === "demo" ? " (simulated)" : ""}.`);
    return c;
  } catch (e) {
    agent("hunter", { state: "failed", task: "Website check failed" });
    log("hunter", `Website check failed: ${(e as Error).message}`, "error");
    return null;
  }
}

export async function requestResearch(b: Business & { score: ReturnType<typeof scoreBusiness> }) {
  const s = get();
  agent("analyst", { state: "analyzing", task: `Researching · ${b.name}`, progress: 0.3 });
  const check = b.website ? s.checks[b.website] : undefined;
  try {
    const res = await api<{ summary: string; strengths: string[]; gaps: string[]; nextSteps: string[]; generator: string }>("/api/analyst", {
      body: {
        name: b.name,
        category: b.primaryTypeLabel,
        distanceMiles: b.distanceM != null ? Math.round(metersToMiles(b.distanceM) * 10) / 10 : undefined,
        rating: b.rating,
        reviews: b.userRatingCount,
        website: b.websiteState,
        phone: b.phoneState,
        status: b.status,
        check: check ? { reachable: check.reachable, https: check.https, hasViewport: check.hasViewport, copyrightYear: check.copyrightYear, responseMs: check.responseMs } : undefined,
        score: b.score.score,
        factors: b.score.factors.map((f) => `${f.label} (${f.points > 0 ? "+" : ""}${f.points})`),
        missing: b.score.missing,
        userNotes: s.notes.filter((n) => n.placeId === b.id).map((n) => n.text),
        campaign: s.campaigns.find((c) => c.id === s.activeCampaignId)?.name,
        demo: b.source === "demo" || s.mode === "demo",
      },
    });
    set((st) => ({ research: { ...st.research, [b.id]: { ...res, at: new Date().toISOString() } } }));
    agent("analyst", { state: "completed", task: `Summary ready · ${b.name}`, complete: true });
    log("analyst", `Research summary for ${b.name} (${res.generator}).`);
    refreshUsage();
  } catch (e) {
    agent("analyst", { state: "failed", task: "Research failed" });
    log("analyst", `Research failed: ${(e as Error).message}`, "error");
    toast.error((e as Error).message);
  }
}

/* ───────────────────────── location ───────────────────────── */

export function requestGeolocation(): Promise<LatLng | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      set({ geoStatus: "unavailable" });
      toast.error("Location isn't available in this browser — enter a city or ZIP instead.");
      return resolve(null);
    }
    set({ geoStatus: "prompting" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        set({ geoStatus: "granted", userLocation: loc });
        resolve(loc);
      },
      (err) => {
        set({ geoStatus: err.code === err.PERMISSION_DENIED ? "denied" : "unavailable" });
        toast.error(err.code === err.PERMISSION_DENIED ? "Location permission denied — type a city or ZIP instead." : "Couldn't get your location — type a city or ZIP instead.");
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  });
}

export async function geocodeQuery(q: string): Promise<{ label: string; location: LatLng } | null> {
  const mode = get().mode;
  const res = await api<{ results: { label: string; location: LatLng }[]; source: string }>(`/api/geocode?q=${encodeURIComponent(q)}&mode=${mode}`);
  if (mode === "live") refreshUsage();
  return res.results[0] ?? null;
}

/* ───────────────────────── commander ───────────────────────── */

export async function submitCommand(text: string) {
  const s = get();
  log("commander", `You: “${text}”`);
  agent("commander", { state: "analyzing", task: "Interpreting instruction", progress: 0.2 });
  let plan: Plan;
  let parser = "rules";
  try {
    const res = await api<{ plan: Plan; parser: string; note?: string }>("/api/commander", { body: { text, useAi: s.useAi && s.mode === "live" && !!s.status?.anthropic } });
    plan = res.plan;
    parser = res.parser;
    if (res.note) log("commander", res.note, "warn");
  } catch (e) {
    agent("commander", { state: "failed", task: "Could not interpret" });
    log("commander", (e as Error).message, "error");
    return;
  }
  log("commander", `Parsed with ${parser === "claude" ? "Claude" : "the rule parser"}: ${plan.explanation}`);

  if (plan.intent === "unknown") {
    agent("commander", { state: "completed", task: "Nothing to search" });
    toast.message("I couldn't find a business search in that.", { description: "Try: “Find plumbers within 5 miles of Chino”." });
    return;
  }
  if (plan.intent === "compare") {
    set((st) => ({ ui: { ...st.ui, compareOpen: true } }));
    agent("commander", { state: "completed", task: "Opened category comparison", complete: true });
    if (!s.businesses.length) toast.message("No results to compare yet — run a scan first.");
    return;
  }

  const filters: Partial<Filters> = {};
  if (plan.filters.website) filters.website = plan.filters.website;
  if (plan.filters.phone) filters.phone = plan.filters.phone;
  if (plan.filters.minRating != null) filters.minRating = plan.filters.minRating;
  if (plan.filters.minReviews != null) filters.minReviews = plan.filters.minReviews;
  if (plan.filters.openNow) filters.openNow = true;

  if (plan.intent === "filter") {
    set((st) => ({ filters: { ...st.filters, ...filters } }));
    agent("commander", { state: "completed", task: "Applied filters (no API call)", complete: true });
    log("commander", "Applied filters to the current results — no new search, no API cost.", "success");
    return;
  }

  let categoryIds = plan.categoryIds;
  let customKeywords = plan.customKeywords;
  let radiusMiles = plan.radiusMiles ? snapRadius(plan.radiusMiles) : s.params.radiusMiles;

  if (plan.intent === "campaign") {
    const camp = s.campaigns.find((c) => c.name.toLowerCase() === (plan.campaignName ?? "").toLowerCase()) ?? (s.campaigns.length === 1 ? s.campaigns[0] : undefined);
    if (!camp) {
      agent("commander", { state: "failed", task: "Campaign not found" });
      log("commander", `No campaign named “${plan.campaignName}”. Create it under Settings → Campaigns.`, "warn");
      set((st) => ({ ui: { ...st.ui, settingsOpen: true, settingsTab: "campaigns" } }));
      return;
    }
    set({ activeCampaignId: camp.id, pixelspun: true });
    if (!categoryIds.length) categoryIds = camp.categoryIds;
    if (camp.radiusMiles && !plan.radiusMiles) radiusMiles = snapRadius(camp.radiusMiles);
    if (camp.requireNoWebsite) filters.website = "not_listed";
    if (camp.requirePhone) filters.phone = "listed";
    if (camp.minRating) filters.minRating = camp.minRating;
    log("commander", `Campaign “${camp.name}” is now active for scoring.`);
  }

  if (!categoryIds.length && !customKeywords.length) {
    categoryIds = s.params.categoryIds;
    customKeywords = s.params.customKeywords;
  }

  // Location
  let center = s.params.center;
  let label = s.params.locationLabel;
  if (plan.location?.kind === "current") {
    agent("commander", { state: "waiting_approval", task: "Waiting for location permission" });
    const loc = s.userLocation ?? (await requestGeolocation());
    if (loc) {
      center = loc;
      label = "My location";
    } else log("commander", "Location unavailable — using the current search centre instead.", "warn");
  } else if (plan.location?.kind === "map_center") {
    center = s.mapCenter;
    label = "Map area";
  } else if (plan.location?.kind === "named" && plan.location.query) {
    agent("commander", { state: "searching", task: `Locating ${plan.location.query}` });
    try {
      const hit = await geocodeQuery(plan.location.query);
      if (!hit) {
        agent("commander", { state: "failed", task: "Location not found" });
        log("commander", `Couldn't find “${plan.location.query}”.${s.mode === "demo" ? " Demo mode only knows a built-in list of US cities." : ""}`, "error");
        toast.error(`Couldn't find “${plan.location.query}”.`);
        return;
      }
      center = hit.location;
      label = hit.label;
    } catch (e) {
      agent("commander", { state: "failed", task: "Geocoding failed" });
      log("commander", (e as Error).message, "error");
      return;
    }
  }

  // Filter-only: the current results already cover this request → no API calls.
  const sameArea = !plan.location && radiusMiles <= s.params.radiusMiles;
  const covered = categoryIds.every((c) => s.params.categoryIds.includes(c)) && customKeywords.every((k) => s.params.customKeywords.includes(k));
  if (sameArea && covered && s.businesses.length && s.scan.mode === s.mode) {
    set((st) => ({
      filters: {
        ...st.filters,
        ...filters,
        hiddenCategories: categoryIds.length < st.params.categoryIds.length ? st.params.categoryIds.filter((c) => !categoryIds.includes(c)) : st.filters.hiddenCategories,
        maxDistanceMiles: plan.radiusMiles ? radiusMiles : st.filters.maxDistanceMiles,
      },
    }));
    agent("commander", { state: "completed", task: "Applied filters — no API calls needed", complete: true });
    log("commander", "Current results already cover this request; applied local filters without new API requests.", "success");
    return;
  }

  await requestScan({ locationLabel: label, center, radiusMiles, categoryIds, customKeywords }, { origin: "commander", plan, filters });
}

export function searchThisArea() {
  const s = get();
  const c = s.mapCenter;
  void requestScan({ ...s.params, center: c, locationLabel: `Map area ${c.lat.toFixed(3)}, ${c.lng.toFixed(3)}` }, { origin: "area" });
}
