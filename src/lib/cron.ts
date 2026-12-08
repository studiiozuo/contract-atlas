// Minimal 5-field cron matcher (UTC): minute hour day-of-month month day-of-week.
// Supports *, numbers, lists (1,2), ranges (1-5) and steps (*/15, 1-30/5).
function fieldMatches(expr: string, value: number, min: number, max: number): boolean {
  return expr.split(",").some((part) => {
    const [rangeStr, stepStr] = part.split("/");
    const step = stepStr ? Number(stepStr) : 1;
    let lo = min;
    let hi = max;
    if (rangeStr !== "*") {
      if (rangeStr.includes("-")) [lo, hi] = rangeStr.split("-").map(Number);
      else {
        lo = Number(rangeStr);
        hi = stepStr ? max : lo;
      }
    }
    if (Number.isNaN(lo) || Number.isNaN(hi)) return false;
    return value >= lo && value <= hi && (value - lo) % step === 0;
  });
}

export function cronMatches(expr: string, d: Date): boolean {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) return false;
  const dow = d.getUTCDay();
  return (
    fieldMatches(f[0], d.getUTCMinutes(), 0, 59) &&
    fieldMatches(f[1], d.getUTCHours(), 0, 23) &&
    fieldMatches(f[2], d.getUTCDate(), 1, 31) &&
    fieldMatches(f[3], d.getUTCMonth() + 1, 1, 12) &&
    (fieldMatches(f[4], dow, 0, 6) || (dow === 0 && fieldMatches(f[4], 7, 0, 7)))
  );
}

export function isValidCron(expr: string): boolean {
  const f = expr.trim().split(/\s+/);
  return f.length === 5 && f.every((x) => /^[\d*,\-/]+$/.test(x));
}
