import "server-only";
// Persistence. Two drivers behind one interface:
//   postgres — DATABASE_URL (Supabase Postgres in production, plain Postgres in tests)
//   local    — a JSON file under LOCAL_DATA_DIR (.data/) for a laptop with nothing configured
// Every tenant-table call takes orgId and can only ever touch that organization's rows.
// Append-only tables (ledger, audit) refuse update/remove in both drivers.
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { TABLES, tableDef, type TableName } from "./schema";
import type { RowMap } from "./types";

export type Row<T extends TableName> = RowMap[T];
export type Where<T extends TableName> = { [K in keyof Row<T>]?: Row<T>[K] | Row<T>[K][] | null };
export interface ListOpts { orderBy?: string; desc?: boolean; limit?: number; gte?: [string, string | number]; lt?: [string, string | number] }

export class StoreError extends Error {
  constructor(public code: "unique_violation" | "immutable" | "not_found" | "invalid", message: string) {
    super(message);
  }
}

export interface Store {
  driver: "local" | "postgres";
  insert<T extends TableName>(t: T, row: Partial<Row<T>>): Promise<Row<T>>;
  get<T extends TableName>(t: T, orgId: string, id: string): Promise<Row<T> | null>;
  list<T extends TableName>(t: T, orgId: string, where?: Where<T>, opts?: ListOpts): Promise<Row<T>[]>;
  count<T extends TableName>(t: T, orgId: string, where?: Where<T>, opts?: ListOpts): Promise<number>;
  update<T extends TableName>(t: T, orgId: string, id: string, patch: Partial<Row<T>>): Promise<Row<T>>;
  /** conditional update: applies only if every `expect` field still matches (optimistic concurrency) */
  compareAndSet<T extends TableName>(t: T, orgId: string, id: string, expect: Where<T>, patch: Partial<Row<T>>): Promise<Row<T> | null>;
  remove<T extends TableName>(t: T, orgId: string, id: string): Promise<void>;
  // global (non-tenant) tables
  getGlobal<T extends "organizations" | "users">(t: T, id: string): Promise<Row<T> | null>;
  findUserByEmail(email: string): Promise<RowMap["users"] | null>;
  updateGlobal<T extends "organizations" | "users">(t: T, id: string, patch: Partial<Row<T>>): Promise<Row<T>>;
  membershipsForUser(userId: string): Promise<RowMap["organization_members"][]>;
  /** org ids with queued work — used by the worker tick */
  orgsWithQueuedTasks(): Promise<string[]>;
  /** every organization id — used by the scheduler (daily reports) */
  listOrgIds(): Promise<string[]>;
}

// Unique constraints the app relies on (mirrors the SQL), enforced by the local driver.
const UNIQUE: Partial<Record<TableName, { cols: string[]; when?: (r: Record<string, unknown>) => boolean }[]>> = {
  organizations: [{ cols: ["slug"] }],
  organization_members: [{ cols: ["org_id", "user_id"] }],
  agents: [{ cols: ["org_id", "agent_key"] }],
  agent_permissions: [{ cols: ["agent_id", "tool"] }],
  transcript_segments: [{ cols: ["transcription_id", "idx"] }],
  approval_requests: [{ cols: ["org_id", "kind", "subject_id"], when: (r) => r.status === "pending" }],
  social_accounts: [{ cols: ["org_id", "platform", "handle"] }],
  published_posts: [{ cols: ["org_id", "url"] }],
  campaign_submissions: [{ cols: ["campaign_id", "url"] }],
  payouts: [{ cols: ["org_id", "payout_reference", "kind"] }],
  budget_limits: [{ cols: ["org_id"] }],
  agent_achievements: [{ cols: ["org_id", "achievement_key"] }],
  office_upgrades: [{ cols: ["org_id", "level"] }],
  agent_tasks: [{ cols: ["org_id", "idempotency_key"] }],
  integration_connections: [{ cols: ["org_id", "provider"] }],
};

function nowIso() {
  return new Date().toISOString();
}

function withDefaults<T extends TableName>(t: T, row: Partial<Row<T>>): Record<string, unknown> {
  const def = tableDef(t);
  const now = nowIso();
  const out: Record<string, unknown> = { ...row };
  out.id ??= randomUUID();
  if (def.columns.includes("created_at")) out.created_at ??= now;
  if (def.updatedAt) out.updated_at ??= now;
  if (!def.global && !out.org_id) throw new StoreError("invalid", `${t}: org_id is required`);
  for (const k of Object.keys(out)) if (!def.columns.includes(k)) throw new StoreError("invalid", `${t}: unknown column ${k}`);
  return out;
}

function matches(r: Record<string, unknown>, where: Record<string, unknown> | undefined) {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      if (!v.includes(r[k] as never)) return false;
    } else if (v === null) {
      if (r[k] !== null && r[k] !== undefined) return false;
    } else if (r[k] !== v) return false;
  }
  return true;
}

function cmp(a: unknown, b: unknown) {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  return (a as number | string) < (b as number | string) ? -1 : 1;
}

function applyOpts<R extends Record<string, unknown>>(rows: R[], opts?: ListOpts): R[] {
  let out = rows;
  if (opts?.gte) {
    const [c, v] = opts.gte;
    out = out.filter((r) => cmp(r[c], v) >= 0);
  }
  if (opts?.lt) {
    const [c, v] = opts.lt;
    out = out.filter((r) => cmp(r[c], v) < 0);
  }
  const col = opts?.orderBy ?? "created_at";
  out = [...out].sort((a, b) => cmp(a[col], b[col]) * (opts?.desc ? -1 : 1));
  if (opts?.limit) out = out.slice(0, opts.limit);
  return out;
}

// ---------------------------------------------------------------- local JSON driver
type Rec = Record<string, unknown>;
type LocalDb = Record<string, Record<string, Rec>>;
const tbl = (d: LocalDb, t: string): Record<string, Rec> => (d[t] ??= {});
const g = globalThis as unknown as { __psLocal?: { cache: LocalDb | null; mtimeMs: number; chain: Promise<void>; file: string } };

function localFile() {
  return path.join(process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data"), "pixelspun.json");
}
function localState() {
  const file = localFile();
  if (!g.__psLocal || g.__psLocal.file !== file) g.__psLocal = { cache: null, mtimeMs: 0, chain: Promise.resolve(), file };
  return g.__psLocal;
}
async function loadLocal(): Promise<LocalDb> {
  const s = localState();
  await s.chain;
  let mtimeMs = -1;
  try {
    mtimeMs = (await fs.stat(s.file)).mtimeMs;
  } catch {
    /* no file yet */
  }
  if (s.cache && mtimeMs === s.mtimeMs) return s.cache;
  try {
    s.cache = JSON.parse(await fs.readFile(s.file, "utf8")) as LocalDb;
  } catch {
    s.cache = s.cache ?? {};
  }
  s.mtimeMs = mtimeMs;
  return s.cache;
}
function persistLocal(): Promise<void> {
  const s = localState();
  const p = s.chain.then(async () => {
    await fs.mkdir(path.dirname(s.file), { recursive: true });
    const tmp = `${s.file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(s.cache));
    await fs.rename(tmp, s.file);
    s.mtimeMs = (await fs.stat(s.file)).mtimeMs;
  });
  s.chain = p.catch(() => {});
  return p;
}
// serialize read-modify-write sections so conditional updates are atomic within the process
let localLock: Promise<unknown> = Promise.resolve();
function locked<R>(fn: () => Promise<R>): Promise<R> {
  const p = localLock.then(fn, fn);
  localLock = p.catch(() => {});
  return p;
}

function checkUnique(db: LocalDb, t: TableName, row: Record<string, unknown>) {
  for (const u of UNIQUE[t] ?? []) {
    if (u.when && !u.when(row)) continue;
    for (const other of Object.values(tbl(db, t))) {
      if (other.id === row.id) continue;
      if (u.when && !u.when(other)) continue;
      if (u.cols.every((c) => String(other[c] ?? "").toLowerCase() === String(row[c] ?? "").toLowerCase()))
        throw new StoreError("unique_violation", `${t}: duplicate ${u.cols.join(",")}`);
    }
  }
  if (t === "users") {
    for (const other of Object.values(db.users ?? {}))
      if (other.id !== row.id && String(other.email).toLowerCase() === String(row.email).toLowerCase())
        throw new StoreError("unique_violation", "users: duplicate email");
  }
}

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export const localStore: Store = {
  driver: "local",
  insert: (t, row) =>
    locked(async () => {
      const db = await loadLocal();
      const full = withDefaults(t, row);
      for (const c of tableDef(t).columns) if (!(c in full)) full[c] = null;
      applyColumnDefaults(t, full);
      checkUnique(db, t, full);
      tbl(db, t)[full.id as string] = full;
      await persistLocal();
      return clone(full) as never;
    }),
  async get(t, orgId, id) {
    const db = await loadLocal();
    const r = db[t]?.[id];
    if (!r || r.org_id !== orgId) return null;
    return clone(r) as never;
  },
  async list(t, orgId, where, opts) {
    const db = await loadLocal();
    const rows = Object.values(tbl(db, t)).filter((r) => r.org_id === orgId && matches(r, where as Record<string, unknown>));
    return clone(applyOpts(rows, opts)) as never;
  },
  async count(t, orgId, where, opts) {
    return (await localStore.list(t, orgId, where, { ...opts, limit: undefined })).length;
  },
  update: (t, orgId, id, patch) =>
    locked(async () => {
      if (tableDef(t).immutable) throw new StoreError("immutable", `${t} is append-only`);
      const db = await loadLocal();
      const r = db[t]?.[id];
      if (!r || r.org_id !== orgId) throw new StoreError("not_found", `${t} ${id} not found`);
      const next = { ...r, ...stripKeys(patch), ...(tableDef(t).updatedAt ? { updated_at: nowIso() } : {}) };
      checkUnique(db, t, next);
      tbl(db, t)[id] = next;
      await persistLocal();
      return clone(next) as never;
    }),
  compareAndSet: (t, orgId, id, expect, patch) =>
    locked(async () => {
      if (tableDef(t).immutable) throw new StoreError("immutable", `${t} is append-only`);
      const db = await loadLocal();
      const r = db[t]?.[id];
      if (!r || r.org_id !== orgId || !matches(r, expect as Record<string, unknown>)) return null;
      const next = { ...r, ...stripKeys(patch), ...(tableDef(t).updatedAt ? { updated_at: nowIso() } : {}) };
      tbl(db, t)[id] = next;
      await persistLocal();
      return clone(next) as never;
    }),
  remove: (t, orgId, id) =>
    locked(async () => {
      if (tableDef(t).immutable) throw new StoreError("immutable", `${t} is append-only`);
      const db = await loadLocal();
      const r = db[t]?.[id];
      if (r && r.org_id === orgId) {
        delete tbl(db, t)[id];
        await persistLocal();
      }
    }),
  async getGlobal(t, id) {
    const db = await loadLocal();
    return clone(db[t]?.[id] ?? null) as never;
  },
  async findUserByEmail(email) {
    const db = await loadLocal();
    const u = Object.values(db.users ?? {}).find((u) => String(u.email).toLowerCase() === email.toLowerCase());
    return clone(u ?? null) as never;
  },
  updateGlobal: (t, id, patch) =>
    locked(async () => {
      const db = await loadLocal();
      const r = db[t]?.[id];
      if (!r) throw new StoreError("not_found", `${t} ${id} not found`);
      const next = { ...r, ...stripKeys(patch), updated_at: nowIso() };
      checkUnique(db, t, next);
      tbl(db, t)[id] = next;
      await persistLocal();
      return clone(next) as never;
    }),
  async membershipsForUser(userId) {
    const db = await loadLocal();
    return clone(Object.values(db.organization_members ?? {}).filter((m) => m.user_id === userId)) as never;
  },
  async orgsWithQueuedTasks() {
    const db = await loadLocal();
    return [...new Set(Object.values(db.agent_tasks ?? {}).filter((r) => ["queued", "waiting_dependencies", "running"].includes(r.status as string)).map((r) => r.org_id as string))];
  },
  async listOrgIds() {
    const db = await loadLocal();
    return Object.keys(db.organizations ?? {});
  },
};

function stripKeys<T extends Record<string, unknown>>(patch: T) {
  const { id: _id, org_id: _org, created_at: _c, ...rest } = patch as Record<string, unknown>;
  void _id;
  void _org;
  void _c;
  return rest;
}

// SQL column defaults the local driver must reproduce so both drivers return the same shapes.
const DEFAULTS: Partial<Record<TableName, Record<string, unknown>>> = {
  organizations: { is_demo: false, settings: {} },
  users: { display_name: "", auth_provider: "local" },
  organization_members: { role: "operator" },
  agents: { permitted_tools: [], requires_approval_for: [], status: "IDLE", paused: false, xp: 0, level: 1, tasks_completed: 0, tasks_failed: 0, api_tokens: 0, api_cost_usd: 0, operating_cost_usd: 0, metrics: {} },
  agent_memories: { metadata: {}, importance: 1 },
  agent_permissions: { allowed: true, requires_approval: false },
  campaigns: { advertiser: "", category: "other", platforms: [], rate_per_1k_usd: 0, eligibility_restrictions: "", content_requirements: "", required_hashtags: [], required_disclosure: "", required_branding: "", source_permission: "unknown", source_permission_evidence: "", submission_instructions: "", status: "DISCOVERED", import_method: "manual", terms_text: "" },
  campaign_rules: { evidence: "" },
  campaign_sources: { status: "authorized" },
  source_assets: { mime_type: "video/mp4", size_bytes: 0, sha256: "", status: "uploaded" },
  transcriptions: { status: "completed", full_text: "", word_count: 0, cost_usd: 0 },
  transcript_segments: { words: [] },
  clip_candidates: { score_breakdown: {}, suggested_title: "", suggested_caption: "", suggested_hashtags: [], editing_notes: "", analyzer: "heuristic", status: "proposed" },
  clip_projects: { captions: [], caption_style: {}, crop: {}, hook_text: "", cta_text: "", export_settings: {}, stage: "editing", production_cost_usd: 0, revision_notes: "", publish_caption: "" },
  render_jobs: { status: "queued", params: {}, cost_usd: 0 },
  quality_reviews: { checks: {}, issues: [], reviewer: "quality_inspector" },
  approval_requests: { summary: "", payload: {}, status: "pending" },
  social_accounts: { display_name: "", connection: "manual", status: "active", daily_post_limit: 3 },
  publishing_jobs: { mode: "manual", status: "prepared", caption: "", hashtags: [], instructions: "" },
  campaign_submissions: { status: "draft", total_views: 0, eligible_views: 0, estimated_reward_usd: 0 },
  view_metrics: { views: 0, eligible_views: 0, likes: 0, comments: 0, shares: 0, source: "manual" },
  reward_transactions: { note: "" },
  payouts: { kind: "payout", currency: "USD", payer: "", note: "" },
  expenses: { vendor: "", description: "", is_estimate: false },
  budget_limits: { daily_spend_limit_usd: 0, paid_services_authorized: false, daily_render_limit: 25, concurrent_jobs: 2, max_source_seconds: 10800, max_daily_tokens: 0, max_campaign_exposure_usd: 0, max_storage_bytes: 21474836480 },
  agent_achievements: { description: "", metadata: {} },
  agent_tasks: { depends_on: [], priority: 50, status: "queued", input_payload: {}, output_schema: "", retry_count: 0, max_retries: 3, cost_ceiling_usd: 0, cost_usd: 0, requires_approval: false },
  agent_events: { level: "info", data: {} },
  integration_connections: { status: "NOT_CONNECTED", scopes: [], usage_count: 0, metadata: {} },
  audit_logs: { details: {} },
  notifications: { body: "" },
};
const NOW_DEFAULTS: Partial<Record<TableName, string[]>> = {
  campaign_sources: ["attested_at"],
  view_metrics: ["captured_at"],
  reward_transactions: ["occurred_at"],
  payouts: ["reconciled_at"],
  expenses: ["incurred_at"],
  agent_achievements: ["unlocked_at"],
  office_upgrades: ["unlocked_at"],
  agent_tasks: ["run_after"],
};
function applyColumnDefaults(t: TableName, row: Record<string, unknown>) {
  for (const [k, v] of Object.entries(DEFAULTS[t] ?? {})) if (row[k] === null || row[k] === undefined) row[k] = clone(v);
  for (const k of NOW_DEFAULTS[t] ?? []) if (row[k] === null || row[k] === undefined) row[k] = nowIso();
}

// ---------------------------------------------------------------- postgres driver
import type { Pool, PoolClient } from "pg";
const gp = globalThis as unknown as { __psPool?: Pool };

async function pool(): Promise<Pool> {
  if (gp.__psPool) return gp.__psPool;
  const pg = await import("pg");
  const { types } = pg.default ?? pg;
  types.setTypeParser(1700, (v: string) => parseFloat(v)); // numeric
  types.setTypeParser(20, (v: string) => Number(v)); // int8
  types.setTypeParser(1184, (v: string) => new Date(v).toISOString()); // timestamptz
  types.setTypeParser(1114, (v: string) => new Date(v + "Z").toISOString());
  const Pool = (pg.default ?? pg).Pool;
  gp.__psPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    ssl: process.env.DATABASE_SSL === "false" || /localhost|127\.0\.0\.1|\/var\/run/.test(process.env.DATABASE_URL ?? "") ? undefined : { rejectUnauthorized: false },
  });
  return gp.__psPool;
}

function q(id: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(id)) throw new StoreError("invalid", `bad identifier ${id}`);
  return `"${id}"`;
}
function enc(t: TableName, col: string, v: unknown) {
  if (v === undefined) return null;
  if ((tableDef(t).json as readonly string[]).includes(col)) return v === null ? null : JSON.stringify(v);
  return v;
}
function mapPgError(e: unknown): never {
  const err = e as { code?: string; message?: string };
  if (err.code === "23505") throw new StoreError("unique_violation", err.message ?? "duplicate");
  if (err.code === "P0001" && /append-only/.test(err.message ?? "")) throw new StoreError("immutable", err.message ?? "append-only");
  throw e;
}
function whereSql<T extends TableName>(t: T, where: Where<T> | undefined, params: unknown[], opts?: ListOpts) {
  const parts: string[] = [];
  const cols = tableDef(t).columns;
  for (const [k, v] of Object.entries(where ?? {})) {
    if (v === undefined) continue;
    if (!cols.includes(k)) throw new StoreError("invalid", `${t}: unknown column ${k}`);
    if (v === null) parts.push(`${q(k)} is null`);
    else if (Array.isArray(v)) {
      params.push(v);
      parts.push(`${q(k)}::text = any($${params.length}::text[])`);
    } else {
      params.push(v);
      parts.push(`${q(k)} = $${params.length}`);
    }
  }
  if (opts?.gte) {
    params.push(opts.gte[1]);
    parts.push(`${q(opts.gte[0])} >= $${params.length}`);
  }
  if (opts?.lt) {
    params.push(opts.lt[1]);
    parts.push(`${q(opts.lt[0])} < $${params.length}`);
  }
  return parts;
}

async function run<R>(fn: (c: PoolClient | Pool) => Promise<R>): Promise<R> {
  try {
    return await fn(await pool());
  } catch (e) {
    return mapPgError(e);
  }
}

export const postgresStore: Store = {
  driver: "postgres",
  insert: (t, row) =>
    run(async (c) => {
      const full = withDefaults(t, row);
      const keys = Object.keys(full);
      const sql = `insert into ${q(t)} (${keys.map(q).join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning *`;
      const r = await c.query(sql, keys.map((k) => enc(t, k, full[k])));
      return r.rows[0];
    }),
  get: (t, orgId, id) =>
    run(async (c) => {
      const r = await c.query(`select * from ${q(t)} where id = $1 and org_id = $2`, [id, orgId]);
      return r.rows[0] ?? null;
    }),
  list: (t, orgId, where, opts) =>
    run(async (c) => {
      const params: unknown[] = [orgId];
      const parts = [`org_id = $1`, ...whereSql(t, where, params, opts)];
      const order = opts?.orderBy ?? "created_at";
      if (!tableDef(t).columns.includes(order)) throw new StoreError("invalid", `${t}: unknown order column ${order}`);
      let sql = `select * from ${q(t)} where ${parts.join(" and ")} order by ${q(order)} ${opts?.desc ? "desc" : "asc"}, id`;
      if (opts?.limit) sql += ` limit ${Math.max(1, Math.floor(opts.limit))}`;
      return (await c.query(sql, params)).rows;
    }),
  count: (t, orgId, where, opts) =>
    run(async (c) => {
      const params: unknown[] = [orgId];
      const parts = [`org_id = $1`, ...whereSql(t, where, params, opts)];
      const r = await c.query(`select count(*)::int as n from ${q(t)} where ${parts.join(" and ")}`, params);
      return r.rows[0].n as number;
    }),
  update: (t, orgId, id, patch) =>
    run(async (c) => {
      if (tableDef(t).immutable) throw new StoreError("immutable", `${t} is append-only`);
      const p = stripKeys(patch as Record<string, unknown>);
      const keys = Object.keys(p).filter((k) => tableDef(t).columns.includes(k));
      if (!keys.length) {
        const cur = await c.query(`select * from ${q(t)} where id=$1 and org_id=$2`, [id, orgId]);
        if (!cur.rows[0]) throw new StoreError("not_found", `${t} ${id} not found`);
        return cur.rows[0];
      }
      const sets = keys.map((k, i) => `${q(k)} = $${i + 3}`).join(", ");
      const r = await c.query(`update ${q(t)} set ${sets} where id = $1 and org_id = $2 returning *`, [id, orgId, ...keys.map((k) => enc(t, k, p[k]))]);
      if (!r.rows[0]) throw new StoreError("not_found", `${t} ${id} not found`);
      return r.rows[0];
    }),
  compareAndSet: (t, orgId, id, expect, patch) =>
    run(async (c) => {
      const p = stripKeys(patch as Record<string, unknown>);
      const keys = Object.keys(p);
      const params: unknown[] = [id, orgId, ...keys.map((k) => enc(t, k, p[k]))];
      const cond = whereSql(t, expect, params);
      const sets = keys.map((k, i) => `${q(k)} = $${i + 3}`).join(", ");
      const r = await c.query(`update ${q(t)} set ${sets} where id = $1 and org_id = $2 ${cond.length ? "and " + cond.join(" and ") : ""} returning *`, params);
      return r.rows[0] ?? null;
    }),
  remove: (t, orgId, id) =>
    run(async (c) => {
      if (tableDef(t).immutable) throw new StoreError("immutable", `${t} is append-only`);
      await c.query(`delete from ${q(t)} where id = $1 and org_id = $2`, [id, orgId]);
    }),
  getGlobal: (t, id) => run(async (c) => (await c.query(`select * from ${q(t)} where id = $1`, [id])).rows[0] ?? null),
  findUserByEmail: (email) => run(async (c) => (await c.query(`select * from users where lower(email) = lower($1)`, [email])).rows[0] ?? null),
  updateGlobal: (t, id, patch) =>
    run(async (c) => {
      const p = stripKeys(patch as Record<string, unknown>);
      const keys = Object.keys(p);
      const sets = keys.map((k, i) => `${q(k)} = $${i + 2}`).join(", ");
      const r = await c.query(`update ${q(t)} set ${sets} where id = $1 returning *`, [id, ...keys.map((k) => enc(t, k, p[k]))]);
      if (!r.rows[0]) throw new StoreError("not_found", `${t} ${id} not found`);
      return r.rows[0];
    }),
  membershipsForUser: (userId) => run(async (c) => (await c.query(`select * from organization_members where user_id = $1 order by created_at`, [userId])).rows),
  orgsWithQueuedTasks: () =>
    run(async (c) => (await c.query(`select distinct org_id from agent_tasks where status in ('queued','waiting_dependencies','running')`)).rows.map((r) => r.org_id as string)),
  listOrgIds: () => run(async (c) => (await c.query(`select id from organizations`)).rows.map((r) => r.id as string)),
};

export function db(): Store {
  return process.env.DATABASE_URL ? postgresStore : localStore;
}

/** test helper: close the pg pool */
export async function closeDb() {
  if (gp.__psPool) {
    await gp.__psPool.end();
    gp.__psPool = undefined;
  }
}

export { TABLES };
