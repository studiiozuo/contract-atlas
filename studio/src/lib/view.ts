import "server-only";
import { db } from "./db";
import type { Company } from "./types";

export type SP = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Whether dashboards include demonstration records. Explicit ?demo=1 / ?demo=0 wins; otherwise demo
 * data is shown only while there is no real data at all (and is labelled as such).
 */
export async function demoScope(sp: Record<string, string | string[] | undefined>) {
  const companies = await db.list<Company>("companies");
  const real = companies.filter((c) => !c.demo).length;
  const demo = companies.length - real;
  const q = one(sp.demo);
  const include = q === "1" ? true : q === "0" ? false : real === 0 && demo > 0;
  return { include, real, demo };
}

export const keepDemo = <T extends { demo?: boolean }>(rows: T[], include: boolean) => (include ? rows : rows.filter((r) => !r.demo));
