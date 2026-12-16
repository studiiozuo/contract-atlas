// Send hours: email goes out only on the chosen days, between start and end, in one time zone.
import { SendWindow } from "@sp/db";

type Local = { day: number; minutes: number; seconds: number; ms: number };

const formatters = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    formatters.set(tz, f);
  }
  return f;
}
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock day of week and time of day at `at` in `tz`. */
export function localTime(at: Date, tz: string): Local {
  const parts = Object.fromEntries(fmt(tz).formatToParts(at).map((p) => [p.type, p.value]));
  return {
    day: WEEKDAY[parts.weekday!]!,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    seconds: Number(parts.second),
    ms: at.getUTCMilliseconds(),
  };
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** The window from Settings, or null when sending is allowed at any time (unset, off or invalid). */
export function parseWindow(raw: unknown): SendWindow | null {
  const p = SendWindow.safeParse(raw);
  return p.success && p.data.enabled ? p.data : null;
}

export function inWindow(w: SendWindow | null, at: Date): boolean {
  if (!w) return true;
  const t = localTime(at, w.timeZone);
  return w.days.includes(t.day) && t.minutes >= toMinutes(w.start) && t.minutes < toMinutes(w.end);
}

/** The next moment the window opens (at or after `from`), to the minute. */
export function nextOpening(w: SendWindow | null, from: Date): Date {
  if (inWindow(w, from)) return from;
  // Step to the next whole minute, then by 15 minutes, then back to the exact minute.
  const t = localTime(from, w!.timeZone);
  let at = new Date(from.getTime() - t.seconds * 1000 - t.ms + 60_000);
  const STEP = 15 * 60_000;
  const limit = from.getTime() + 8 * 86_400_000;
  while (!inWindow(w, at) && at.getTime() < limit) at = new Date(at.getTime() + STEP);
  for (let back = new Date(at.getTime() - 60_000); back > from && inWindow(w, back); back = new Date(back.getTime() - 60_000)) at = back;
  return at;
}

/** Midnight of `now`'s date in `tz` (in the server's own zone when tz is unset). The daily cap counts from here. */
export function startOfDayIn(now: Date, tz?: string): Date {
  if (!tz) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const t = localTime(now, tz);
  return new Date(now.getTime() - t.minutes * 60_000 - t.seconds * 1000 - t.ms);
}

export function describeWindow(w: SendWindow | null): string {
  if (!w) return "Any time";
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const days = [...w.days].sort((a, b) => a - b);
  const run = days.length > 2 && days.every((d, i) => i === 0 || d === days[i - 1]! + 1);
  const dayText = days.length === 7 ? "Every day" : run ? `${names[days[0]!]}–${names[days.at(-1)!]}` : days.map((d) => names[d]).join(", ");
  return `${dayText} ${w.start}–${w.end} (${w.timeZone})`;
}
