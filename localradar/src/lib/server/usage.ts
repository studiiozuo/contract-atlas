import "server-only";
/**
 * Server-side API usage ledger and budget enforcement.
 *
 * Storage: Supabase `api_usage` (when a service-role key is configured), else a local
 * JSON file in .data/ (development), else memory. Estimates only — not Google billing.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { priceOf, SKU_PRICES } from "../pricing";
import { DEFAULT_BUDGET, type BudgetSettings, type UsageSnapshot } from "../types";
import { env, hasSupabaseAdmin } from "./env";

type Entry = { at: string; sku: string; requests: number; cost: number; ok: boolean };
type Ledger = { entries: Entry[]; budget: BudgetSettings };

const DATA_DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "usage.json");

const g = globalThis as unknown as { __lrLedger?: Ledger; __lrStore?: UsageSnapshot["store"]; __lrQueue?: Promise<void>; __lrLast?: number };

function defaults(): BudgetSettings {
  return {
    ...DEFAULT_BUDGET,
    ...(env.monthlyBudget ? { monthlyBudget: env.monthlyBudget } : {}),
    ...(env.dailyBudget ? { dailyBudget: env.dailyBudget } : {}),
  };
}

const admin = () => (hasSupabaseAdmin() ? createClient(env.supabaseUrl, env.supabaseService, { auth: { persistSession: false } }) : null);

async function load(): Promise<Ledger> {
  if (g.__lrLedger) return g.__lrLedger;
  let ledger: Ledger = { entries: [], budget: defaults() };
  g.__lrStore = "memory";
  const sb = admin();
  if (sb) {
    const since = new Date(Date.now() - 35 * 86400_000).toISOString();
    const [{ data: rows, error }, { data: setting }] = await Promise.all([
      sb.from("api_usage").select("created_at, sku, requests, estimated_cost, ok").gte("created_at", since).limit(20000),
      sb.from("application_settings").select("value").eq("key", "budget").is("user_id", null).maybeSingle(),
    ]);
    if (!error) {
      ledger = {
        entries: (rows ?? []).map((r) => ({ at: r.created_at, sku: r.sku, requests: r.requests, cost: Number(r.estimated_cost), ok: r.ok })),
        budget: { ...defaults(), ...((setting?.value as Partial<BudgetSettings>) ?? {}) },
      };
      g.__lrStore = "supabase";
    }
  } else {
    try {
      ledger = JSON.parse(await readFile(FILE, "utf8")) as Ledger;
      ledger.budget = { ...defaults(), ...ledger.budget };
      g.__lrStore = "file";
    } catch {
      try {
        await mkdir(DATA_DIR, { recursive: true });
        g.__lrStore = "file";
      } catch {
        g.__lrStore = "memory";
      }
    }
  }
  g.__lrLedger = ledger;
  return ledger;
}

async function persist(ledger: Ledger, entry?: Entry, userId?: string | null) {
  const sb = admin();
  if (g.__lrStore === "supabase" && sb) {
    if (entry) await sb.from("api_usage").insert({ sku: entry.sku, requests: entry.requests, estimated_cost: entry.cost, ok: entry.ok, user_id: userId ?? null });
    return;
  }
  if (g.__lrStore === "file") {
    const cutoff = Date.now() - 62 * 86400_000;
    ledger.entries = ledger.entries.filter((e) => Date.parse(e.at) > cutoff);
    await writeFile(FILE, JSON.stringify(ledger)).catch(() => {
      g.__lrStore = "memory";
    });
  }
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const monthKey = (d: Date) => d.toISOString().slice(0, 7);

export async function snapshot(): Promise<UsageSnapshot> {
  const l = await load();
  const now = new Date();
  const today = dayKey(now);
  const month = monthKey(now);
  const snap: UsageSnapshot = {
    today: { requests: 0, cost: 0 },
    month: { requests: 0, cost: 0 },
    bySku: {},
    daily: [],
    limits: l.budget,
    store: g.__lrStore ?? "memory",
  };
  const days = new Map<string, { cost: number; requests: number }>();
  for (let i = 13; i >= 0; i--) days.set(dayKey(new Date(now.getTime() - i * 86400_000)), { cost: 0, requests: 0 });
  for (const e of l.entries) {
    const d = new Date(e.at);
    if (dayKey(d) === today) {
      snap.today.requests += e.requests;
      snap.today.cost += e.cost;
    }
    if (monthKey(d) === month) {
      snap.month.requests += e.requests;
      snap.month.cost += e.cost;
      const s = (snap.bySku[e.sku] ??= { requests: 0, cost: 0 });
      s.requests += e.requests;
      s.cost += e.cost;
    }
    const dd = days.get(dayKey(d));
    if (dd) {
      dd.cost += e.cost;
      dd.requests += e.requests;
    }
  }
  snap.daily = [...days.entries()].map(([date, v]) => ({ date, ...v }));
  return snap;
}

export async function setBudget(patch: Partial<BudgetSettings>): Promise<BudgetSettings> {
  const l = await load();
  l.budget = { ...l.budget, ...patch };
  const sb = admin();
  if (g.__lrStore === "supabase" && sb) {
    await sb.from("application_settings").upsert({ key: "budget", user_id: null, value: l.budget }, { onConflict: "key" });
  } else await persist(l);
  return l.budget;
}

export class BudgetError extends Error {
  constructor(
    message: string,
    public estimate: { cost: number; requests: number; remainingDaily: number; remainingMonthly: number },
  ) {
    super(message);
  }
}

export type Estimate = {
  requests: number;
  cost: number;
  remainingDaily: number;
  remainingMonthly: number;
  needsApproval: boolean;
  reason?: string;
  overBy: number;
};

export async function estimate(items: { sku: string; count: number }[]): Promise<Estimate> {
  const s = await snapshot();
  const cost = items.reduce((a, i) => a + priceOf(i.sku) * i.count, 0);
  const requests = items.reduce((a, i) => a + i.count, 0);
  const remainingDaily = s.limits.dailyBudget - s.today.cost;
  const remainingMonthly = s.limits.monthlyBudget - s.month.cost;
  const overBy = Math.max(0, cost - remainingDaily, cost - remainingMonthly);
  const reasons: string[] = [];
  if (cost > remainingDaily) reasons.push(`exceeds remaining daily budget ($${Math.max(0, remainingDaily).toFixed(2)})`);
  if (cost > remainingMonthly) reasons.push(`exceeds remaining monthly budget ($${Math.max(0, remainingMonthly).toFixed(2)})`);
  return { requests, cost, remainingDaily, remainingMonthly, needsApproval: reasons.length > 0, reason: reasons.join("; ") || undefined, overBy };
}

/* Approval tokens: stateless HMAC so they work across serverless instances. */
function secret() {
  return env.approvalSecret || createHmac("sha256", "localradar").update(env.placesKey || "dev").digest("hex");
}
export function issueApproval(maxOverUsd: number, ttlMs = 15 * 60_000): string {
  const payload = Buffer.from(JSON.stringify({ max: Math.round(maxOverUsd * 1000) / 1000 + 0.05, exp: Date.now() + ttlMs })).toString("base64url");
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyApproval(token?: string | null): number {
  if (!token) return 0;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return 0;
  const expect = createHmac("sha256", secret()).update(payload).digest("base64url");
  if (expect.length !== sig.length || !timingSafeEqual(Buffer.from(expect), Buffer.from(sig))) return 0;
  const { max, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { max: number; exp: number };
  return exp > Date.now() ? max : 0;
}

/** Throws BudgetError when the request would exceed the configured estimated budget
 * and no valid approval token covers the overage. */
export async function guard(sku: string, approval?: string | null) {
  const e = await estimate([{ sku, count: 1 }]);
  if (e.needsApproval && e.overBy > verifyApproval(approval)) {
    throw new BudgetError(`Estimated cost ${SKU_PRICES[sku]?.label ?? sku} ${e.reason}. Approval required.`, e);
  }
}

export async function record(sku: string, ok: boolean, userId?: string | null, count = 1) {
  const l = await load();
  const entry: Entry = { at: new Date().toISOString(), sku, requests: count, cost: ok ? priceOf(sku) * count : 0, ok };
  l.entries.push(entry);
  await persist(l, entry, userId);
}

/** Serialise outgoing Google requests with a minimum gap (simple throttle). */
export async function throttle(): Promise<void> {
  const { throttleMs } = (await load()).budget;
  const prev = g.__lrQueue ?? Promise.resolve();
  let release!: () => void;
  g.__lrQueue = new Promise<void>((r) => (release = r));
  await prev;
  const wait = Math.max(0, (g.__lrLast ?? 0) + throttleMs - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  g.__lrLast = Date.now();
  release();
}

/* Short-lived duplicate-request cache (session-scale, in memory only). Google content is
 * not written to disk or a database. */
const cache = new Map<string, { at: number; value: unknown }>();
const CACHE_TTL = 10 * 60_000;
export function cached<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value as T;
  if (hit) cache.delete(key);
  return undefined;
}
export function remember(key: string, value: unknown) {
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
}
