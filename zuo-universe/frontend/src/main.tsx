import { createRoot, type Root } from 'react-dom/client';
import { lazy, Suspense, type ComponentType } from 'react';
import { universe } from './lib/data';
import { detectTier } from './lib/device';
import { initAudio } from './lib/audio';
import { initMotion } from './lib/motion';
import type { IslandContext, IslandProps } from './islands/context';

/**
 * Island registry. `mode`:
 *  - replace: React takes over the element (server markup is the no-JS fallback)
 *  - append:  server markup stays; React renders alongside it
 * `scene`: needs WebGL; skipped on the static tier or when scenes are disabled.
 */
type Loader = () => Promise<ComponentType<IslandProps<never>>>;
const pick = <K extends string>(p: Promise<Record<K, unknown>>, k: K) => p.then((m) => m[k] as ComponentType<IslandProps<never>>);
const scenes = () => import('./islands/SceneIslands');

const ISLANDS: Record<string, { load: Loader; mode: 'replace' | 'append'; scene?: boolean; eager?: boolean }> = {
  controls: { load: () => pick(import('./islands/Controls'), 'Controls'), mode: 'replace', eager: true },
  intro: { load: () => pick(import('./islands/Intro'), 'Intro'), mode: 'append', scene: true, eager: true },
  'hero-scene': { load: () => pick(scenes(), 'HeroSceneIsland'), mode: 'append', scene: true, eager: true },
  'env-scene': { load: () => pick(scenes(), 'EnvSceneIsland'), mode: 'append', scene: true, eager: true },
  nexus: { load: () => pick(scenes(), 'NexusIsland'), mode: 'append', scene: true },
  agents: { load: () => pick(scenes(), 'AgentsIsland'), mode: 'append', scene: true },
  ventures: { load: () => pick(scenes(), 'VenturesIsland'), mode: 'append', scene: true },
  merch: { load: () => pick(scenes(), 'MerchIsland'), mode: 'append', scene: true },
  devices: { load: () => pick(scenes(), 'DevicesIsland'), mode: 'append', scene: true },
  economics: { load: () => pick(import('./islands/Economics'), 'Economics'), mode: 'replace' },
  pipeline: { load: () => pick(import('./islands/Pipeline'), 'Pipeline'), mode: 'append' },
  player: { load: () => pick(import('./islands/Player'), 'Player'), mode: 'replace' },
  compare: { load: () => pick(import('./islands/Compare'), 'Compare'), mode: 'replace' },
  radar: { load: () => pick(import('./islands/Radar'), 'Radar'), mode: 'append' },
  timeline: { load: () => pick(import('./islands/Timeline'), 'Timeline'), mode: 'append' },
  command: { load: () => pick(import('./islands/Command'), 'Command'), mode: 'replace' },
  inquiry: { load: () => pick(import('./islands/Inquiry'), 'Inquiry'), mode: 'append' },
};

const roots: Root[] = [];

function mount(el: HTMLElement, ctxBase: Omit<IslandContext, 'el'>): void {
  const name = el.dataset.island ?? '';
  const def = ISLANDS[name];
  if (!def || el.dataset.mounted) return;
  if (def.scene && (ctxBase.tier === 'static' || !ctxBase.data.experience?.sceneEnabled)) return;
  if (name === 'intro') {
    // Decide before downloading anything heavy.
    void import('./islands/Intro').then(({ shouldPlayIntro }) => {
      if (shouldPlayIntro({ ...ctxBase, el })) render();
    });
    return;
  }
  render();

  function render() {
    el.dataset.mounted = '1';
    let props: Record<string, unknown> = {};
    try { props = JSON.parse(el.dataset.props || '{}'); } catch { /* ignore */ }
    let host: HTMLElement = el;
    if (def.mode === 'append') {
      host = document.createElement('div');
      host.className = 'zuo-island__root';
      if (def.scene) Object.assign(host.style, { position: 'absolute', inset: '0' });
      el.appendChild(host);
    }
    const Comp = lazy(async () => ({ default: await def.load() }));
    const root = createRoot(host);
    roots.push(root);
    root.render(<Suspense fallback={null}><Comp ctx={{ ...ctxBase, el }} props={props as never} /></Suspense>);
  }
}

function boot(): void {
  const data = universe();
  if (!data.site) return;
  const tier = detectTier(data.experience?.quality ?? 'auto');
  document.documentElement.dataset.tier = tier;
  const ctxBase = { data, tier };

  const els = Array.from(document.querySelectorAll<HTMLElement>('[data-island]'));
  const lazyEls: HTMLElement[] = [];
  els.forEach((el) => (ISLANDS[el.dataset.island ?? '']?.eager ? mount(el, ctxBase) : lazyEls.push(el)));

  // Everything else mounts as it approaches the viewport (lazy-loaded 3D).
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        io.unobserve(e.target);
        mount(e.target as HTMLElement, ctxBase);
      }
    });
  }, { rootMargin: '400px 0px' });
  lazyEls.forEach((el) => io.observe(el));

  initAudio();
  void initMotion();

  document.querySelectorAll<HTMLButtonElement>('[data-print]').forEach((b) => b.addEventListener('click', () => window.print()));

  // Optional anonymous analytics to the Python service (environment views only, no identifiers).
  if (data.api?.analytics && data.api.python && data.current) {
    const body = JSON.stringify({ environment: data.current, tier });
    navigator.sendBeacon?.(`${data.api.python.replace(/\/$/, '')}/analytics/event`, new Blob([body], { type: 'text/plain;charset=UTF-8' }) /* simple request: no CORS preflight */);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
