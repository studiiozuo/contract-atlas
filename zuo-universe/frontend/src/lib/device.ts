import type { Quality } from './types';
import { getPrefs, reducedMotion } from './prefs';

let webgl: boolean | null = null;

export function hasWebGL(): boolean {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    webgl = !!gl;
    (gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

export function isMobile(): boolean {
  return matchMedia('(pointer: coarse)').matches || /iPhone|iPad|Android/i.test(navigator.userAgent);
}

interface NavigatorExtras { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } }

/**
 * Device capability tier. Order of precedence: visitor override → admin setting →
 * detection. Detection is deliberately conservative: content never depends on it.
 */
export function detectTier(adminQuality: Quality | 'auto' = 'auto'): Quality {
  const pref = getPrefs().quality;
  if (pref !== 'auto') return pref === 'static' || hasWebGL() ? pref : 'static';
  if (adminQuality !== 'auto') return adminQuality === 'static' || hasWebGL() ? adminQuality : 'static';
  if (!hasWebGL()) return 'static';
  const n = navigator as Navigator & NavigatorExtras;
  if (n.connection?.saveData) return 'low';
  const mem = n.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mem <= 2 || cores <= 2) return 'low';
  if (reducedMotion()) return 'low';
  if (isMobile()) return 'medium';
  return mem >= 8 && cores >= 8 ? 'high' : 'medium';
}

export interface TierSettings { dpr: [number, number]; particles: number; antialias: boolean; detail: number }

export function tierSettings(tier: Quality, baseParticles = 6000): TierSettings {
  switch (tier) {
    case 'high':
      return { dpr: [1, 2], particles: baseParticles, antialias: true, detail: 1 };
    case 'medium':
      return { dpr: [1, 1.5], particles: Math.round(baseParticles * 0.5), antialias: true, detail: 0.7 };
    default:
      return { dpr: [0.75, 1], particles: Math.round(baseParticles * 0.22), antialias: false, detail: 0.45 };
  }
}
