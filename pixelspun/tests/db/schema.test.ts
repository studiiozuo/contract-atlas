// Database tests (run via scripts/test-db.sh with DATABASE_URL pointing at a throwaway cluster).
import { afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { TABLES } from "@/lib/db/schema";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const client = url ? new pg.Client({ connectionString: url }) : null;
afterAll(async () => client?.end());

d("schema parity", () => {
  it("every table and column in src/lib/db/schema.ts exists, and vice versa", async () => {
    await client!.connect();
    const r = await client!.query(`select table_name, column_name from information_schema.columns where table_schema='public'`);
    const actual = new Map<string, Set<string>>();
    for (const row of r.rows) (actual.get(row.table_name) ?? actual.set(row.table_name, new Set()).get(row.table_name)!).add(row.column_name);
    for (const [t, def] of Object.entries(TABLES)) {
      expect(actual.has(t), `table ${t}`).toBe(true);
      expect([...actual.get(t)!].sort(), `columns of ${t}`).toEqual([...def.columns].sort());
    }
    expect([...actual.keys()].sort()).toEqual(Object.keys(TABLES).sort());
  });

  it("RLS is enabled on every table", async () => {
    const r = await client!.query(`select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`);
    expect(r.rows.map((x) => x.relname)).toEqual([]);
  });
});

d("row-level security: cross-organization access", () => {
  it("a member sees only their organization; ledger rows are immutable; secrets are not readable", async () => {
    const c = client!;
    const ids = await c.query(`
      with u1 as (insert into users(email) values ('rls-a-'||gen_random_uuid()||'@x.io') returning id),
           u2 as (insert into users(email) values ('rls-b-'||gen_random_uuid()||'@x.io') returning id),
           o1 as (insert into organizations(name, slug) values ('A', 'a-'||gen_random_uuid()) returning id),
           o2 as (insert into organizations(name, slug) values ('B', 'b-'||gen_random_uuid()) returning id)
      select (select id from u1) u1, (select id from u2) u2, (select id from o1) o1, (select id from o2) o2`);
    const { u1, u2, o1, o2 } = ids.rows[0];
    await c.query(`insert into organization_members(org_id,user_id,role) values ($1,$2,'owner'),($3,$4,'owner')`, [o1, u1, o2, u2]);
    await c.query(`insert into campaigns(org_id,name) values ($1,'A-camp'),($2,'B-camp')`, [o1, o2]);
    await c.query(`insert into integration_connections(org_id,provider,encrypted_credentials) values ($1,'claude','v1.secret')`, [o1]);
    const asUser = async (uid: string, sql: string, params: unknown[] = []) => {
      await c.query("begin");
      try {
        await c.query(`set local role authenticated`);
        await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
        return await c.query(sql, params);
      } finally {
        await c.query("rollback");
      }
    };
    expect((await asUser(u1, `select name from campaigns`)).rows.map((r) => r.name)).toEqual(["A-camp"]);
    expect((await asUser(u2, `select name from campaigns`)).rows.map((r) => r.name)).toEqual(["B-camp"]);
    expect((await asUser(u1, `select id from organizations`)).rows.map((r) => r.id)).toEqual([o1]);
    // cannot write into another org
    await expect(asUser(u1, `insert into campaigns(org_id,name) values ($1,'evil')`, [o2])).rejects.toThrow(/row-level security/);
    expect((await asUser(u1, `update campaigns set name='x' where org_id=$1`, [o2])).rowCount).toBe(0);
    // secrets: no column privilege on encrypted_credentials
    await expect(asUser(u1, `select encrypted_credentials from integration_connections`)).rejects.toThrow(/permission denied/);
    expect((await asUser(u1, `select provider from integration_connections`)).rows.length).toBe(1);
    await expect(asUser(u1, `select password_hash from users`)).rejects.toThrow(/permission denied/);
    // anonymous: nothing
    await c.query("begin");
    await c.query("set local role anon");
    await expect(c.query(`select * from campaigns`)).rejects.toThrow(/permission denied/);
    await c.query("rollback");
    // immutable ledger even for the table owner
    const camp = await c.query(`select id from campaigns where org_id=$1`, [o1]);
    await c.query(`insert into expenses(org_id,category,amount_usd) values ($1,'api',1)`, [o1]);
    await expect(c.query(`update expenses set amount_usd=0 where org_id=$1`, [o1])).rejects.toThrow(/append-only/);
    await expect(c.query(`delete from audit_logs where org_id=$1`, [o1])).resolves.toBeTruthy(); // statement-level OK when no rows match
    await c.query(`insert into audit_logs(org_id,actor_type,actor_id,action) values ($1,'system','t','x')`, [o1]);
    await expect(c.query(`delete from audit_logs where org_id=$1`, [o1])).rejects.toThrow(/append-only/);
    // idempotency + duplicate-submission constraints
    await c.query(`insert into agent_tasks(org_id,agent_key,task_type,idempotency_key) values ($1,'x','y','k1')`, [o1]);
    await expect(c.query(`insert into agent_tasks(org_id,agent_key,task_type,idempotency_key) values ($1,'x','y','k1')`, [o1])).rejects.toThrow(/duplicate key/);
    void camp;
  });
});
