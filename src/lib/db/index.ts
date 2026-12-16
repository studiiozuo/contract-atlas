import "server-only";
// Persistence layer. Two drivers behind one interface:
//  - "supabase": Postgres via Supabase (production). Each collection is a table (see supabase/migrations).
//  - "local":    a JSON file under .data/ for local development on a laptop with no services configured.
// The driver is picked from env: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY => supabase, otherwise local.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const COLLECTIONS = [
  "company_profiles",
  "scoring_profiles",
  "opportunities",
  "suppliers",
  "agent_configs",
  "agent_runs",
  "findings",
  "approvals",
  "proposals",
  "contracts",
  "awards",
  "reports",
  "jobs",
  "saved_searches",
  "settings",
  "audit_log",
  // Bathtub CEOs funding command center (supabase/migrations/0002_funding.sql)
  "funding_leads",
  "investor_contacts",
  "funding_deals",
  "funding_communications",
  "closing_tasks",
  "funding_transactions",
  "funding_sources",
] as const;
export type Collection = (typeof COLLECTIONS)[number];

export interface Store {
  driver: "local" | "supabase";
  list<T extends { id: string }>(c: Collection): Promise<T[]>;
  get<T extends { id: string }>(c: Collection, id: string): Promise<T | null>;
  upsert<T extends { id: string }>(c: Collection, doc: T): Promise<T>;
  upsertMany<T extends { id: string }>(c: Collection, docs: T[]): Promise<void>;
  remove(c: Collection, id: string): Promise<void>;
}

// ---------------------------------------------------------------- local JSON driver
type LocalDb = Partial<Record<Collection, Record<string, unknown>>>;
const DATA_DIR = process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");
// Next.js bundles route handlers and pages separately, so module-level variables are NOT shared
// between them. Keep the cache on globalThis (one per process) and reload whenever the file's
// mtime changes (another process, e.g. a second server instance, wrote it).
const g = globalThis as unknown as { __atlasLocal?: { cache: LocalDb | null; mtimeMs: number; writeChain: Promise<void> } };
const state = (g.__atlasLocal ??= { cache: null, mtimeMs: 0, writeChain: Promise.resolve() });

async function loadLocal(): Promise<LocalDb> {
  await state.writeChain; // never read while a write is in flight
  let mtimeMs = -1;
  try {
    mtimeMs = (await fs.stat(DB_FILE)).mtimeMs;
  } catch {
    /* no file yet */
  }
  if (state.cache && mtimeMs === state.mtimeMs) return state.cache;
  try {
    state.cache = JSON.parse(await fs.readFile(DB_FILE, "utf8")) as LocalDb;
  } catch {
    state.cache = state.cache ?? {};
  }
  state.mtimeMs = mtimeMs;
  return state.cache;
}
function persistLocal(): Promise<void> {
  // serialize writes; write to temp file then rename (atomic on POSIX)
  const p = state.writeChain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state.cache));
    await fs.rename(tmp, DB_FILE);
    state.mtimeMs = (await fs.stat(DB_FILE)).mtimeMs;
  });
  state.writeChain = p.catch(() => {}); // a failed write surfaces to its caller, not to later reads
  return p;
}

const localStore: Store = {
  driver: "local",
  async list<T>(c: Collection) {
    const db = await loadLocal();
    return Object.values(db[c] ?? {}) as T[];
  },
  async get<T>(c: Collection, id: string) {
    const db = await loadLocal();
    return ((db[c] ?? {})[id] as T) ?? null;
  },
  async upsert<T extends { id: string }>(c: Collection, doc: T) {
    const db = await loadLocal();
    db[c] = db[c] ?? {};
    db[c]![doc.id] = doc;
    await persistLocal();
    return doc;
  },
  async upsertMany<T extends { id: string }>(c: Collection, docs: T[]) {
    const db = await loadLocal();
    db[c] = db[c] ?? {};
    for (const d of docs) db[c]![d.id] = d;
    await persistLocal();
  },
  async remove(c: Collection, id: string) {
    const db = await loadLocal();
    if (db[c]) delete db[c]![id];
    await persistLocal();
  },
};

// ---------------------------------------------------------------- supabase driver
let sb: SupabaseClient | null = null;
function supa(): SupabaseClient {
  if (!sb) {
    sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  }
  return sb;
}
const PAGE = 1000;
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
  async upsert<T extends { id: string }>(c: Collection, doc: T) {
    const { error } = await supa().from(c).upsert({ id: doc.id, data: doc, updated_at: new Date().toISOString() });
    if (error) throw new Error(`[db] upsert ${c}: ${error.message}`);
    return doc;
  },
  async upsertMany<T extends { id: string }>(c: Collection, docs: T[]) {
    for (let i = 0; i < docs.length; i += 500) {
      const chunk = docs.slice(i, i + 500).map((d) => ({ id: d.id, data: d, updated_at: new Date().toISOString() }));
      const { error } = await supa().from(c).upsert(chunk);
      if (error) throw new Error(`[db] upsertMany ${c}: ${error.message}`);
    }
  },
  async remove(c: Collection, id: string) {
    const { error } = await supa().from(c).delete().eq("id", id);
    if (error) throw new Error(`[db] remove ${c}: ${error.message}`);
  },
};

export const db: Store = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseStore : localStore;

export function newId(prefix = ""): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}
