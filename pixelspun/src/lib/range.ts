// Parse ?from=YYYY-MM-DD&to=YYYY-MM-DD (to is inclusive → exclusive next day) or ?range=7d|30d|90d|365d|all.
export function rangeFrom(q: URLSearchParams, now = new Date()): { from?: Date; to?: Date } {
  const d = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00Z") : undefined);
  const from = d(q.get("from"));
  const toIncl = d(q.get("to"));
  if (from || toIncl) return { from, to: toIncl ? new Date(toIncl.getTime() + 86400000) : undefined };
  const m = q.get("range")?.match(/^(\d{1,4})d$/);
  if (m) return { from: new Date(now.getTime() - Number(m[1]) * 86400000) };
  return {};
}
