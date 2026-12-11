// Executes supabase/migrations/0002_pixelspun.sql on an embedded Postgres (PGlite) and checks the guarantees.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create function auth.uid() returns uuid language sql as 'select null::uuid'; create publication supabase_realtime;`);
  const sql = readFileSync("supabase/migrations/0002_pixelspun.sql", "utf8");
  await db.exec(sql);
  await db.exec(sql); // re-runnable
  await db.exec(`insert into pw_departments (id, env, data) values ('engineering','demo','{}'),('engineering','live','{}');
    insert into pw_agents (id, env, data, department_id) values ('GROK-013','demo','{}','engineering');`);
}, 60_000);

describe("0002_pixelspun migration", () => {
  it("creates every requested table with RLS", async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int n from pg_tables where tablename like 'pw_%' and rowsecurity`);
    expect(r.rows[0].n).toBe(40);
    for (const t of ["users", "organizations", "agents", "agent_experience_transactions", "task_dependencies", "quality_reviews", "headquarters_upgrades", "audit_logs"]) {
      const x = await db.query(`select 1 from pg_tables where tablename = $1`, [`pw_${t}`]);
      expect(x.rows.length).toBe(1);
    }
  });
  it("foreign keys include env, so live rows cannot reference demo rows", async () => {
    await expect(db.exec(`begin; insert into pw_clients (id, env, data) values ('c','live','{}'); insert into pw_projects (id, env, data, client_id) values ('p','live','{}','c'); insert into pw_tasks (id, env, data, project_id, agent_id) values ('t','live','{}','p','GROK-013'); commit;`)).rejects.toThrow(/foreign key/);
    await db.exec("rollback");
  });
  it("ledgers are append-only; only demo rows can be reset", async () => {
    await db.exec(`insert into pw_audit_logs (id, env, data) values ('a1','live','{}'), ('d1','demo','{}')`);
    await expect(db.exec(`update pw_audit_logs set data='{}' where id='a1'`)).rejects.toThrow(/append-only/);
    await expect(db.exec(`delete from pw_audit_logs where id='a1'`)).rejects.toThrow(/append-only/);
    await db.exec(`select pw_reset_demo_collection('pw_audit_logs')`);
    const r = await db.query<{ env: string }>(`select env from pw_audit_logs`);
    expect(r.rows.map((x) => x.env)).toEqual(["live"]);
  });
  it("XP idempotency keys are unique per environment", async () => {
    await db.exec(`insert into pw_agent_experience_transactions (id, env, data, agent_id, idempotency_key) values ('x1','demo','{}','GROK-013','k')`);
    await expect(db.exec(`insert into pw_agent_experience_transactions (id, env, data, agent_id, idempotency_key) values ('x2','demo','{}','GROK-013','k')`)).rejects.toThrow();
  });
  it("pw_claim_job leases once, re-leases after expiry, never crosses environments", async () => {
    await db.exec(`insert into pw_jobs (id, env, data, status, run_after, idempotency_key) values ('j1','demo','{"attempts":0}','queued', now() - interval '1 second', 'k1')`);
    const c1 = await db.query<{ id: string; a: string }>(`select id, data->>'attempts' a from pw_claim_job('demo', 60)`);
    expect(c1.rows).toEqual([{ id: "j1", a: "1" }]);
    expect((await db.query(`select id from pw_claim_job('demo', 60)`)).rows).toHaveLength(0);
    expect((await db.query(`select id from pw_claim_job('live', 60)`)).rows).toHaveLength(0);
    await db.exec(`update pw_jobs set lease_until = now() - interval '1 second' where id='j1'`);
    const c3 = await db.query<{ a: string }>(`select data->>'attempts' a from pw_claim_job('demo', 60)`);
    expect(c3.rows[0].a).toBe("2");
  });
});
