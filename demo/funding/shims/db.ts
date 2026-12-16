// In-browser store with the same interface as src/lib/db, seeded from a snapshot and kept in localStorage.
import seed from "../seed.json";
export const COLLECTIONS = ["funding_leads", "funding_sources", "investor_contacts", "funding_communications", "funding_deals", "closing_tasks", "funding_transactions", "audit_log", "settings", "jobs", "agent_runs"] as const;
export type Collection = (typeof COLLECTIONS)[number];
const KEY = "bathtub-funding-demo-v1";
type Data = Record<string, Record<string, unknown>>;
function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return structuredClone((seed as { db: Data }).db);
}
let data = load();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {}
};
export function resetDemo() {
  localStorage.removeItem(KEY);
  data = structuredClone((seed as { db: Data }).db);
}
const coll = (c: string) => (data[c] ??= {});
export const db = {
  driver: "local" as const,
  async list<T>(c: Collection): Promise<T[]> {
    return Object.values(coll(c)).map((x) => structuredClone(x)) as T[];
  },
  async get<T>(c: Collection, id: string): Promise<T | null> {
    const v = coll(c)[id];
    return v ? (structuredClone(v) as T) : null;
  },
  async upsert<T extends { id: string }>(c: Collection, doc: T): Promise<T> {
    coll(c)[doc.id] = structuredClone(doc);
    save();
    return doc;
  },
  async upsertMany<T extends { id: string }>(c: Collection, docs: T[]) {
    for (const d of docs) coll(c)[d.id] = structuredClone(d);
    save();
  },
  async remove(c: Collection, id: string) {
    delete coll(c)[id];
    save();
  },
};
export function newId(prefix = ""): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}
