import "server-only";
import { db, nowIso } from "../../db";
import type { Company } from "../../types";

/** Companies for a batch: one explicit id, or the best-scored ones that `need` the work. */
export async function pickCompanies(input: Record<string, unknown>, limit: number, need: (c: Company) => boolean): Promise<Company[]> {
  if (typeof input.companyId === "string") {
    const c = await db.get<Company>("companies", input.companyId);
    return c ? [c] : [];
  }
  const ids = Array.isArray(input.companyIds) ? (input.companyIds as string[]) : null;
  const all = await db.list<Company>("companies");
  return all
    .filter((c) => (ids ? ids.includes(c.id) : true) && c.stage !== "closed_lost" && need(c))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.discoveredAt.localeCompare(a.discoveredAt))
    .slice(0, limit);
}

export const daysSince = (iso?: string) => (iso ? (Date.now() - new Date(iso).getTime()) / 86_400_000 : Infinity);
export const checked = (c: Company, agent: string) => c.checkedAt?.[agent];

export async function markChecked(c: Company, agent: string): Promise<Company> {
  const fresh = (await db.get<Company>("companies", c.id)) ?? c;
  const next = { ...fresh, checkedAt: { ...(fresh.checkedAt ?? {}), [agent]: nowIso() }, updatedAt: nowIso() };
  await db.upsert("companies", next);
  return next;
}

export function stableId(prefix: string, ...parts: string[]) {
  return `${prefix}${Buffer.from(parts.join("|")).toString("base64url").replace(/[^a-zA-Z0-9]/g, "").slice(-28)}`;
}
