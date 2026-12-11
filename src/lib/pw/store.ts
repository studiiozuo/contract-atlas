import "server-only";
// PixelSpun persistence. One interface, two drivers:
//  - Supabase Postgres (production): tables `pw_<collection>` (see supabase/migrations/0002_pixelspun.sql),
//    each with id, env, data jsonb and projected foreign-key columns. Rows are filtered by env.
//  - Local JSON (laptop dev): `.data/pixelspun-<env>.json`, one file per environment.
// Demo and live data are physically separated: different files locally, env-partitioned rows (+ RLS) in Postgres.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env, Job } from "./types";

export const PW_COLLECTIONS = [
  "organizations", "users", "departments", "agents", "agent_levels", "agent_skills", "agent_memories", "agent_events",
  "agent_experience_transactions", "agent_achievements", "agent_promotions", "agent_workstations", "agent_training",
  "opportunities", "marketplace_accounts", "proposals", "clients", "contracts", "projects", "tasks", "task_dependencies",
  "task_assignments", "task_execution_logs", "deliverables", "quality_reviews", "approvals", "invoices", "payments", "refunds",
  "expenses", "api_usage", "revenue_transactions", "headquarters_levels", "headquarters_upgrades", "integrations",
  "system_settings", "audit_logs", "orders", "notifications", "jobs",
] as const;
export type PwCollection = (typeof PW_COLLECTIONS)[number];

/** Append-only collections: no update or delete through the store (enforced by DB triggers too). */
export const IMMUTABLE: PwCollection[] = ["agent_experience_transactions", "audit_logs", "revenue_transactions"];

/** Columns projected out of `data` for foreign keys and indexes in Postgres. field → column. */
export const PROJECTED: Partial<Record<PwCollection, Record<string, string>>> = {
  users: { authUserId: "auth_user_id" },
  agents: { department: "department_id", supervisorId: "supervisor_id" },
  agent_skills: { agentId: "agent_id" },
  agent_memories: { agentId: "agent_id" },
  agent_events: { agentId: "agent_id", taskId: "task_id", at: "at" },
  agent_experience_transactions: { agentId: "agent_id", idempotencyKey: "idempotency_key" },
  agent_achievements: { agentId: "agent_id" },
  agent_promotions: { agentId: "agent_id" },
  agent_workstations: { agentId: "agent_id" },
  agent_training: { agentId: "agent_id" },
  proposals: { opportunityId: "opportunity_id", agentId: "agent_id" },
  contracts: { clientId: "client_id", opportunityId: "opportunity_id" },
  projects: { clientId: "client_id", contractId: "contract_id", stage: "stage", portalToken: "portal_token" },
  tasks: { projectId: "project_id", agentId: "agent_id", status: "status" },
  task_dependencies: { taskId: "task_id", dependsOn: "depends_on" },
  task_assignments: { taskId: "task_id", agentId: "agent_id" },
  task_execution_logs: { taskId: "task_id", agentId: "agent_id" },
  deliverables: { projectId: "project_id", taskId: "task_id" },
  quality_reviews: { projectId: "project_id", taskId: "task_id", reviewerAgentId: "reviewer_agent_id" },
  approvals: { status: "status", kind: "kind" },
  invoices: { projectId: "project_id", clientId: "client_id" },
  payments: { projectId: "project_id", reference: "reference", status: "status" },
  refunds: { paymentId: "payment_id" },
  api_usage: { agentId: "agent_id", taskId: "task_id", at: "at" },
  revenue_transactions: { paymentId: "payment_id" },
  orders: { portalToken: "portal_token", stripeSessionId: "stripe_session_id" },
  jobs: { idempotencyKey: "idempotency_key", status: "status", runAfter: "run_after", leaseUntil: "lease_until" },
};

export interface PwStore {
  driver: "local" | "supabase";
  env: Env;
  list<T>(c: PwCollection): Promise<T[]>;
  get<T>(c: PwCollection, id: string): Promise<T | null>;
  upsert<T extends { id: string }>(c: PwCollection, doc: T): Promise<T>;
  upsertMany<T extends { id: string }>(c: PwCollection, docs: T[]): Promise<void>;
  /** Insert-only. Returns false if a record with the same id (or idempotency key) already exists. */
  append<T extends { id: string; idempotencyKey?: string }>(c: PwCollection, doc: T): Promise<boolean>;
  remove(c: PwCollection, id: string): Promise<void>;
  /** Atomically lease the next runnable job (queued, or leased with an expired lease). */
  claimJob(leaseSec: number, now?: Date): Promise<Job | null>;
  reset(): Promise<void>;
}

// ---------------------------------------------------------------- local driver
type LocalDb = Partial<Record<PwCollection, Record<string, unknown>>>;
const DATA_DIR = process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data");
interface LocalState { cache: LocalDb | null; mtimeMs: number; chain: Promise<void> }
const g = globalThis as unknown as { __pwLocal?: Record<string, LocalState> };
g.__pwLocal ??= {};

function localStore(env: Env): PwStore {
  const file = path.join(DATA_DIR, `pixelspun-${env}.json`);
  const st = (g.__pwLocal![env] ??= { cache: null, mtimeMs: 0, chain: Promise.resolve() });
  const load = async (): Promise<LocalDb> => {
    await st.chain;
    let m = -1;
    try { m = (await fs.stat(file)).mtimeMs; } catch { /* none */ }
    if (st.cache && m === st.mtimeMs) return st.cache;
    try { st.cache = JSON.parse(await fs.readFile(file, "utf8")); } catch { st.cache = st.cache ?? {}; }
    st.mtimeMs = m;
    return st.cache!;
  };
  const persist = () => {
    const p = st.chain.then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(st.cache));
      await fs.rename(tmp, file);
      st.mtimeMs = (await fs.stat(file)).mtimeMs;
    });
    st.chain = p.catch(() => {});
    return p;
  };
  // Serialise read-modify-write sections so concurrent requests in one process can't interleave.
  let mutex: Promise<unknown> = Promise.resolve();
  const exclusive = <R>(fn: () => Promise<R>): Promise<R> => {
    const run = mutex.then(fn, fn);
    mutex = run.catch(() => {});
    return run;
  };
  return {
    driver: "local",
    env,
    async list<T>(c: PwCollection) { return Object.values((await load())[c] ?? {}) as T[]; },
    async get<T>(c: PwCollection, id: string) { return (((await load())[c] ?? {})[id] as T) ?? null; },
    upsert: <T extends { id: string }>(c: PwCollection, doc: T) => exclusive(async () => {
      if (IMMUTABLE.includes(c)) throw new Error(`${c} is append-only`);
      const db = await load();
      (db[c] ??= {})[doc.id] = doc;
      await persist();
      return doc;
    }),
    upsertMany: <T extends { id: string }>(c: PwCollection, docs: T[]) => exclusive(async () => {
      const db = await load();
      db[c] ??= {};
      for (const d of docs) {
        if (IMMUTABLE.includes(c) && db[c]![d.id]) throw new Error(`${c} is append-only`);
        db[c]![d.id] = d;
      }
      await persist();
    }),
    append: <T extends { id: string; idempotencyKey?: string }>(c: PwCollection, doc: T) => exclusive(async () => {
      const db = await load();
      const col = (db[c] ??= {});
      if (col[doc.id]) return false;
      if (doc.idempotencyKey && Object.values(col).some((d) => (d as { idempotencyKey?: string }).idempotencyKey === doc.idempotencyKey)) return false;
      col[doc.id] = doc;
      await persist();
      return true;
    }),
    remove: (c: PwCollection, id: string) => exclusive(async () => {
      if (IMMUTABLE.includes(c)) throw new Error(`${c} is append-only`);
      const db = await load();
      if (db[c]) delete db[c]![id];
      await persist();
    }),
    claimJob: (leaseSec: number, now = new Date()) => exclusive(async () => {
      const db = await load();
      const jobs = Object.values(db.jobs ?? {}) as Job[];
      const iso = now.toISOString();
      const next = jobs
        .filter((j) => (j.status === "queued" && j.runAfter <= iso) || (j.status === "leased" && (j.leaseUntil ?? "") < iso))
        .sort((a, b) => a.runAfter.localeCompare(b.runAfter))[0];
      if (!next) return null;
      const leased: Job = { ...next, status: "leased", attempts: next.attempts + 1, leaseUntil: new Date(now.getTime() + leaseSec * 1000).toISOString() };
      db.jobs![leased.id] = leased;
      await persist();
      return leased;
    }),
    reset: () => exclusive(async () => {
      if (env !== "demo") throw new Error("Only the demo environment can be reset");
      st.cache = {};
      await persist();
    }),
  };
}

// ---------------------------------------------------------------- supabase driver
let sb: SupabaseClient | null = null;
const supa = () => (sb ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }));
const table = (c: PwCollection) => `pw_${c}`;
function row(c: PwCollection, env: Env, doc: { id: string } & Record<string, unknown>) {
  const r: Record<string, unknown> = { id: doc.id, env, data: doc, updated_at: new Date().toISOString() };
  for (const [field, col] of Object.entries(PROJECTED[c] ?? {})) r[col] = doc[field] === "" || doc[field] === undefined ? null : doc[field];
  return r;
}
function supabaseStore(env: Env): PwStore {
  return {
    driver: "supabase",
    env,
    async list<T>(c: PwCollection) {
      const out: T[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supa().from(table(c)).select("data").eq("env", env).range(from, from + 999);
        if (error) throw new Error(`[pw] list ${c}: ${error.message}`);
        out.push(...(data ?? []).map((r) => r.data as T));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
    async get<T>(c: PwCollection, id: string) {
      const { data, error } = await supa().from(table(c)).select("data").eq("env", env).eq("id", id).maybeSingle();
      if (error) throw new Error(`[pw] get ${c}: ${error.message}`);
      return (data?.data as T) ?? null;
    },
    async upsert<T extends { id: string }>(c: PwCollection, doc: T) {
      if (IMMUTABLE.includes(c)) throw new Error(`${c} is append-only`);
      const { error } = await supa().from(table(c)).upsert(row(c, env, doc as T & Record<string, unknown>));
      if (error) throw new Error(`[pw] upsert ${c}: ${error.message}`);
      return doc;
    },
    async upsertMany<T extends { id: string }>(c: PwCollection, docs: T[]) {
      for (let i = 0; i < docs.length; i += 500) {
        const chunk = docs.slice(i, i + 500).map((d) => row(c, env, d as T & Record<string, unknown>));
        const q = IMMUTABLE.includes(c) ? supa().from(table(c)).insert(chunk) : supa().from(table(c)).upsert(chunk);
        const { error } = await q;
        if (error) throw new Error(`[pw] upsertMany ${c}: ${error.message}`);
      }
    },
    async append<T extends { id: string }>(c: PwCollection, doc: T) {
      const { error } = await supa().from(table(c)).insert(row(c, env, doc as T & Record<string, unknown>));
      if (error?.code === "23505") return false; // unique violation: already recorded
      if (error) throw new Error(`[pw] append ${c}: ${error.message}`);
      return true;
    },
    async remove(c: PwCollection, id: string) {
      if (IMMUTABLE.includes(c)) throw new Error(`${c} is append-only`);
      const { error } = await supa().from(table(c)).delete().eq("env", env).eq("id", id);
      if (error) throw new Error(`[pw] remove ${c}: ${error.message}`);
    },
    async claimJob(leaseSec: number) {
      const { data, error } = await supa().rpc("pw_claim_job", { p_env: env, p_lease_seconds: leaseSec });
      if (error) throw new Error(`[pw] claimJob: ${error.message}`);
      const r = Array.isArray(data) ? data[0] : data;
      return (r?.data as Job) ?? null;
    },
    async reset() {
      if (env !== "demo") throw new Error("Only the demo environment can be reset");
      for (const c of [...PW_COLLECTIONS].reverse()) {
        const { error } = await supa().rpc("pw_reset_demo_collection", { p_table: table(c) });
        if (error) throw new Error(`[pw] reset ${c}: ${error.message}`);
      }
    },
  };
}

export const supabaseConfigured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const stores: Partial<Record<Env, PwStore>> = {};
export function storeFor(env: Env): PwStore {
  return (stores[env] ??= supabaseConfigured() ? supabaseStore(env) : localStore(env));
}

export const newId = (prefix = "") => `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
export const nowIso = () => new Date().toISOString();
