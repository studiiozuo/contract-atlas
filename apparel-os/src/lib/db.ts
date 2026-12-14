import "server-only";
// Persistence. Two drivers behind one interface:
//  - "supabase": Postgres via Supabase (production). Each collection is a table with (id, data jsonb, status, updated_at).
//  - "local":    a JSON file under .data/ for development with no services configured.
// SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY => supabase; otherwise local. The service-role key never leaves the server.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const COLLECTIONS = [
  "users",
  "agents",
  "agent_tasks",
  "batches",
  "job_events",
  "trends",
  "collections",
  "designs",
  "design_versions",
  "design_approvals",
  "approval_tokens",
  "graphic_assets",
  "products",
  "supplier_products",
  "supplier_mappings",
  "store_connections",
  "channel_listings",
  "orders",
  "fulfillment_events",
  "marketing_campaigns",
  "marketing_assets",
  "customer_inquiries",
  "sales_metrics",
  "expenses",
  "notifications",
  "audit_logs",
  "settings",
  "secrets",
] as const;
export type Collection = (typeof COLLECTIONS)[number];
type Doc = { id: string };

export interface Store {
  driver: "local" | "supabase";
  list<T extends Doc>(c: Collection): Promise<T[]>;
  get<T extends Doc>(c: Collection, id: string): Promise<T | null>;
  upsert<T extends Doc>(c: Collection, doc: T): Promise<T>;
  upsertMany<T extends Doc>(c: Collection, docs: T[]): Promise<void>;
  remove(c: Collection, id: string): Promise<void>;
  /** Atomically set `patch` on a document only if its `status` currently equals `expectedStatus`. */
  claim<T extends Doc & { status: string }>(c: Collection, id: string, expectedStatus: string, patch: Partial<T>): Promise<T | null>;
}

// ──────────────────────────────────────────────────────────── local JSON driver
type LocalDb = Partial<Record<Collection, Record<string, unknown>>>;
export const DATA_DIR = process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data");
const DB_FILE = () => path.join(DATA_DIR, "db.json");
// Route handlers and pages are bundled separately, so keep the cache on globalThis.
const g = globalThis as unknown as { __gtLocal?: { cache: LocalDb | null; mtimeMs: number; chain: Promise<void> } };
const state = (g.__gtLocal ??= { cache: null, mtimeMs: 0, chain: Promise.resolve() });

async function loadLocal(): Promise<LocalDb> {
  await state.chain;
  let mtimeMs = -1;
  try {
    mtimeMs = (await fs.stat(DB_FILE())).mtimeMs;
  } catch {
    /* no file yet */
  }
  if (state.cache && mtimeMs === state.mtimeMs) return state.cache;
  try {
    state.cache = JSON.parse(await fs.readFile(DB_FILE(), "utf8")) as LocalDb;
  } catch {
    state.cache = state.cache ?? {};
  }
  state.mtimeMs = mtimeMs;
  return state.cache;
}
function persistLocal(): Promise<void> {
  const p = state.chain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE()}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state.cache));
    await fs.rename(tmp, DB_FILE());
    state.mtimeMs = (await fs.stat(DB_FILE())).mtimeMs;
  });
  state.chain = p.catch(() => {});
  return p;
}
const clone = <T>(v: T): T => structuredClone(v);

const localStore: Store = {
  driver: "local",
  async list<T>(c: Collection) {
    const db = await loadLocal();
    return Object.values(db[c] ?? {}).map(clone) as T[];
  },
  async get<T>(c: Collection, id: string) {
    const db = await loadLocal();
    const v = (db[c] ?? {})[id];
    return v ? (clone(v) as T) : null;
  },
  async upsert<T extends Doc>(c: Collection, doc: T) {
    const db = await loadLocal();
    (db[c] ??= {})[doc.id] = clone(doc);
    await persistLocal();
    return doc;
  },
  async upsertMany<T extends Doc>(c: Collection, docs: T[]) {
    const db = await loadLocal();
    const m = (db[c] ??= {});
    for (const d of docs) m[d.id] = clone(d);
    await persistLocal();
  },
  async remove(c: Collection, id: string) {
    const db = await loadLocal();
    if (db[c]) delete db[c]![id];
    await persistLocal();
  },
  async claim<T extends Doc & { status: string }>(c: Collection, id: string, expected: string, patch: Partial<T>) {
    const db = await loadLocal();
    const cur = (db[c] ?? {})[id] as T | undefined;
    if (!cur || cur.status !== expected) return null;
    const next = { ...cur, ...patch } as T;
    db[c]![id] = next; // synchronous check-and-set inside one event-loop turn
    await persistLocal();
    return clone(next);
  },
};

// ──────────────────────────────────────────────────────────── supabase driver
let sb: SupabaseClient | null = null;
function supa(): SupabaseClient {
  return (sb ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }));
}
const PAGE = 1000;
const row = (d: Doc & { status?: unknown }) => ({
  id: d.id,
  data: d,
  status: typeof d.status === "string" ? d.status : null,
  updated_at: new Date().toISOString(),
});
const supabaseStore: Store = {
  driver: "supabase",
  async list<T>(c: Collection) {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supa().from(c).select("data").range(from, from + PAGE - 1);
      if (error) throw new Error(`[db] list ${c}: ${error.message}`);
      out.push(...(data ?? []).map((r) => r.data as T));
      if (!data || data.length < PAGE) break;
    }
    return out;
  },
  async get<T>(c: Collection, id: string) {
    const { data, error } = await supa().from(c).select("data").eq("id", id).maybeSingle();
    if (error) throw new Error(`[db] get ${c}: ${error.message}`);
    return (data?.data as T) ?? null;
  },
  async upsert<T extends Doc>(c: Collection, doc: T) {
    const { error } = await supa().from(c).upsert(row(doc));
    if (error) throw new Error(`[db] upsert ${c}: ${error.message}`);
    return doc;
  },
  async upsertMany<T extends Doc>(c: Collection, docs: T[]) {
    for (let i = 0; i < docs.length; i += 500) {
      const { error } = await supa().from(c).upsert(docs.slice(i, i + 500).map(row));
      if (error) throw new Error(`[db] upsertMany ${c}: ${error.message}`);
    }
  },
  async remove(c: Collection, id: string) {
    const { error } = await supa().from(c).delete().eq("id", id);
    if (error) throw new Error(`[db] remove ${c}: ${error.message}`);
  },
  async claim<T extends Doc & { status: string }>(c: Collection, id: string, expected: string, patch: Partial<T>) {
    const cur = await this.get<T>(c, id);
    if (!cur || cur.status !== expected) return null;
    const next = { ...cur, ...patch } as T;
    // Conditional update on the indexed status column: only one worker wins.
    const { data, error } = await supa().from(c).update(row(next)).eq("id", id).eq("status", expected).select("id");
    if (error) throw new Error(`[db] claim ${c}: ${error.message}`);
    return data && data.length ? next : null;
  },
};

export const db: Store = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseStore : localStore;

export function newId(prefix = ""): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
}
export const now = () => new Date().toISOString();
