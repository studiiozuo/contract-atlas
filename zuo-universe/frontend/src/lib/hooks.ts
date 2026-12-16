import { useEffect, useState } from 'react';
import { getPrefs, onPrefs, reducedMotion, type Prefs } from './prefs';

export function usePrefs(): Prefs {
  const [p, set] = useState(getPrefs());
  useEffect(() => onPrefs(set), []);
  return p;
}

/** Whether full motion is allowed right now (reactive to the visitor toggle). */
export function useMotion(): boolean {
  usePrefs();
  return !reducedMotion();
}
