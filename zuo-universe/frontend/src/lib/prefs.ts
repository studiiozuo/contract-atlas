/** Visitor preferences persisted in localStorage, with a tiny change bus. */
export interface Prefs { muted: boolean; motion: 'auto' | 'reduced'; quality: 'auto' | 'high' | 'medium' | 'low' | 'static' }

const KEY = 'zuo:prefs';
const defaults: Prefs = { muted: true, motion: 'auto', quality: 'auto' };
const listeners = new Set<(p: Prefs) => void>();

function read(): Prefs {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Prefs>) };
  } catch {
    return { ...defaults };
  }
}

let current = read();

export const getPrefs = (): Prefs => current;

export function setPrefs(patch: Partial<Prefs>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode: keep in memory */
  }
  listeners.forEach((l) => l(current));
}

export function onPrefs(fn: (p: Prefs) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function systemReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True when animation should be minimised (system setting or visitor toggle). */
export function reducedMotion(): boolean {
  return systemReducedMotion() || current.motion === 'reduced';
}
