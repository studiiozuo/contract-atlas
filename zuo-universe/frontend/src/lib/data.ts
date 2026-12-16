import type { Universe } from './types';

let cached: Universe | null = null;

/** The server-rendered JSON payload (footer.php). Never fetched: no extra request. */
export function universe(): Universe {
  if (cached) return cached;
  const el = document.getElementById('zuo-data');
  cached = el ? (JSON.parse(el.textContent || '{}') as Universe) : ({} as Universe);
  return cached;
}

export const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
export const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || d);
