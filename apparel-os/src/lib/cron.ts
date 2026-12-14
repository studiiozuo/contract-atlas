// Minimal 5-field cron matcher (UTC): minute hour day-of-month month day-of-week. Supports *, */n, a-b, lists.
function field(expr: string, v: number, min: number, max: number) {
  return expr.split(",").some((part) => {
    const [range, stepS] = part.split("/");
    const step = stepS ? Number(stepS) : 1;
    let lo = min, hi = max;
    if (range !== "*") {
      const [a, b] = range.split("-").map(Number);
      lo = a;
      hi = b ?? (stepS ? max : a);
    }
    return v >= lo && v <= hi && (v - lo) % step === 0;
  });
}
export function cronMatches(expr: string, d: Date) {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) return false;
  return field(f[0], d.getUTCMinutes(), 0, 59) && field(f[1], d.getUTCHours(), 0, 23) && field(f[2], d.getUTCDate(), 1, 31) && field(f[3], d.getUTCMonth() + 1, 1, 12) && field(f[4], d.getUTCDay(), 0, 6);
}
