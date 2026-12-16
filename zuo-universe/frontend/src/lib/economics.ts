/** Mirror of zuo_economics() (PHP) and zuo_services.economics (Python). Kept identical by tests. */
export interface EconInputs { duration: number; hours: number; cost: number; revenue: number; episodes: number }
export interface EconResult {
  runtimeSeconds: number; hours: number; expenses: number; revenue: number; contribution: number; margin: number;
}

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

export function calculate(i: EconInputs): EconResult {
  const episodes = Math.max(1, Math.floor(clamp(i.episodes, 1, 1000)));
  const duration = clamp(i.duration, 0, 7200);
  const hours = clamp(i.hours, 0, 1000);
  const cost = clamp(i.cost, 0, 1e7);
  const revenuePer = clamp(i.revenue, 0, 1e7);
  const revenue = revenuePer * episodes;
  const expenses = cost * episodes;
  const contribution = revenue - expenses;
  return {
    runtimeSeconds: duration * episodes,
    hours: hours * episodes,
    expenses,
    revenue,
    contribution,
    margin: revenue > 0 ? contribution / revenue : 0,
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

export function money(v: number): string {
  return (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
}
