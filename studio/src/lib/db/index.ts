import "server-only";
// Persistence. Two drivers behind one interface:
//  - "supabase": Supabase Postgres (production). Run supabase/migrations first.
//  - "local":    a JSON file under .data/ — for local development and demo mode only.
// Picked from env: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY => supabase, otherwise local.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { rowColumns, type Table } from "./tables";

export interface Store {
  driver: "local" | "supabase";
  list<T extends { id: string }>(t: Table): Promise<T[]>;
  where<T extends { id: string }>(t: Table, field: string, value: string): Promise<T[]>;
  get<T extends { id: string }>(t: Table, id: string): Promise<T | null>;
  upsert<T extends { id: string }>(t: Table, doc: T): Promise<T>;
  upsertMany<T extends { id: string }>(t: Table, docs: T[]): Promise<void>;
  remove(t: Table, id: string): Promise<void>;
  count(t: Table): Promise<number>;
}

// ---------------------------------------------------------------- local JSON driver
type LocalDb = Partial<Record<Table, Record<string, unknown>>>;
const DATA_DIR = process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "studio.json");
// Route handlers and pages are bundled separately; keep one cache per process on globalThis and
// reload whenever the file's mtime changes.
const g = globalThis as unknown as { __studioDb?: { cache: LocalDb | null; mtimeMs: number; chain: Promise<void> } };
const state = (g.__studioDb ??= { cache: null, mtimeMs: 0, chain: Promise.resolve() });

async function load(): Promise<LocalDb> {
  await state.chain;
  let mtimeMs = -1;
  try {
    mtimeMs = (await fs.stat(DB_FILE)).mtimeMs;
  } catch {
    /* none yet */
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
function persist(): Promise<void> {
  const p = state.chain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state.cache));
    await fs.rename(tmp, DB_FILE);
    state.mtimeMs = (await fs.stat(DB_FILE)).mtimeMs;
  });
  state.chain = p.catch(() => {});
  return p;
}

const local: Store = {
  driver: "local",
  async list<T>(t: Table) {
    return Object.values((await load())[t] ?? {}) as T[];
  },
  async where<T>(t: Table, field: string, value: string) {
    return (Object.values((await load())[t] ?? {}) as Record<string, unknown>[]).filter((r) => r[field] === value) as T[];
  },
  async get<T>(t: Table, id: string) {
    return (((await load())[t] ?? {})[id] as T) ?? null;
  },
  async upsert<T extends { id: string }>(t: Table, doc: T) {
    const d = await load();
    (d[t] ??= {})[doc.id] = doc;
    await persist();
    return doc;
  },
  async upsertMany<T extends { id: string }>(t: Table, docs: T[]) {
    const d = await load();
    const m = (d[t] ??= {});
    for (const x of docs) m[x.id] = x;
    await persist();
  },
  async remove(t: Table, id: string) {
    const d = await load();
    if (d[t]) delete d[t]![id];
    await persist();
  },
  async count(t: Table) {
    return Object.keys((await load())[t] ?? {}).length;
  },
};

// ---------------------------------------------------------------- Supabase driver
let sb: SupabaseClient | null = null;
function supa() {
  return (sb ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }));
}
const PAGE = 1000;
function toRow(t: Table, doc: { id: string }) {
  return { id: doc.id, ...rowColumns(t, doc as unknown as Record<string, unknown>), data: doc, updated_at: new Date().toISOString() };
}
const supabase: Store = {
  driver: "supabase",
  async list<T>(t: Table) {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supa().from(t).select("data").order("id").range(from, from + PAGE - 1);
      if (error) throw new Error(`[db] list ${t}: ${error.message}`);
      out.push(...(data ?? []).map((r) => r.data as T));
      if (!data || data.length < PAGE) break;
    }
    return out;
  },
  async where<T>(t: Table, field: string, value: string) {
    const { data, error } = await supa().from(t).select("data").eq(`data->>${field}`, value).limit(5000);
    if (error) throw new Error(`[db] where ${t}: ${error.message}`);
    return (data ?? []).map((r) => r.data as T);
  },
  async get<T>(t: Table, id: string) {
    const { data, error } = await supa().from(t).select("data").eq("id", id).maybeSingle();
    if (error) throw new Error(`[db] get ${t}: ${error.message}`);
    return (data?.data as T) ?? null;
  },
  async upsert<T extends { id: string }>(t: Table, doc: T) {
    const { error } = await supa().from(t).upsert(toRow(t, doc));
    if (error) throw new Error(`[db] upsert ${t}: ${error.message}`);
    return doc;
  },
  async upsertMany<T extends { id: string }>(t: Table, docs: T[]) {
    for (let i = 0; i < docs.length; i += 500) {
      const { error } = await supa().from(t).upsert(docs.slice(i, i + 500).map((d) => toRow(t, d)));
      if (error) throw new Error(`[db] upsertMany ${t}: ${error.message}`);
    }
  },
  async remove(t: Table, id: string) {
    const { error } = await supa().from(t).delete().eq("id", id);
    if (error) throw new Error(`[db] remove ${t}: ${error.message}`);
  },
  async count(t: Table) {
    const { count, error } = await supa().from(t).select("id", { count: "exact", head: true });
    if (error) throw new Error(`[db] count ${t}: ${error.message}`);
    return count ?? 0;
  },
};

export const supabaseConfigured = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const db: Store = supabaseConfigured() ? supabase : local;

export function newId(prefix = ""): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}
export const nowIso = () => new Date().toISOString();
