import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Stage } from '../three/Stage';
import { IntroScene, type IntroState } from '../scenes/IntroScene';
import { tierSettings } from '../lib/device';
import { chime } from '../lib/audio';
import type { IslandProps } from './context';
import { reducedMotion } from '../lib/prefs';

const SEEN = 'zuo:intro-seen';

export function shouldPlayIntro(ctx: IslandProps['ctx']): boolean {
  const x = ctx.data.experience;
  if (!x.intro || ctx.tier === 'static') return false;
  if (reducedMotion()) return false; // no cinematic for reduced-motion users: straight to content
  if (new URLSearchParams(location.search).has('nointro')) return false;
  if (location.hash) return false; // deep link: go straight to content
  try {
    if (x.introOnce && sessionStorage.getItem(SEEN)) return false;
  } catch { /* ignore */ }
  return true;
}

/**
 * Opening cinematic (3–5 s, skippable). Particles converge into the chrome
 * structure and ZUO monogram, then the camera flies through into the site.
 * The page underneath is fully rendered and readable the whole time.
 */
export function Intro({ ctx }: IslandProps) {
  const seconds = Math.min(5, Math.max(3, ctx.data.experience.introSeconds || 4));
  const [done, setDone] = useState(false);
  const overlay = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const state = useRef<IntroState>({ progress: 0, disperse: 0, cameraZ: 16, structure: 0 }).current;
  const tl = useRef<{ kill: () => void; progress: (v: number) => unknown } | null>(null);

  const finish = () => {
    try { sessionStorage.setItem(SEEN, '1'); } catch { /* ignore */ }
    tl.current?.kill();
    setDone(true);
    document.documentElement.classList.remove('zuo-intro-open');
    window.dispatchEvent(new CustomEvent('zuo:intro-done'));
  };

  useEffect(() => {
    document.documentElement.classList.add('zuo-intro-open');
    let alive = true;
    void import('gsap').then(({ gsap }) => {
      if (!alive) return;
      const S = seconds;
      const t = gsap.timeline({ onComplete: finish });
      t.to(state, { progress: 1, duration: S * 0.45, ease: 'power2.inOut' }, 0)
        .to(state, { structure: 1, duration: S * 0.35, ease: 'expo.out' }, S * 0.18)
        .to(state, { cameraZ: 10.5, duration: S * 0.6, ease: 'power1.inOut' }, 0)
        .add(() => chime(), S * 0.42)
        .to(copy.current, { opacity: 1, y: 0, duration: S * 0.2, ease: 'power2.out' }, S * 0.4)
        .to(state, { disperse: 1, duration: S * 0.3, ease: 'power3.in' }, S * 0.72)
        .to(state, { cameraZ: 1.5, duration: S * 0.3, ease: 'power3.in' }, S * 0.72)
        .to(copy.current, { opacity: 0, scale: 1.08, duration: S * 0.18 }, S * 0.8)
        .to(overlay.current, { opacity: 0, duration: S * 0.16, ease: 'power1.in' }, S * 0.84)
        .to(bar.current, { width: '100%', duration: S, ease: 'none' }, 0);
      tl.current = t;
      // QA hook: ?introhold=0.5 freezes the timeline at that fraction (for screenshots/tests).
      const hold = new URLSearchParams(location.search).get('introhold');
      if (hold !== null) t.progress(Math.min(0.95, Math.max(0, Number(hold) || 0))).pause();
    });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', esc);
    return () => { alive = false; window.removeEventListener('keydown', esc); tl.current?.kill(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (done) return null;
  const s = tierSettings(ctx.tier, ctx.data.experience.particles);
  const enter = () => { finish(); document.getElementById('nexus')?.scrollIntoView({ behavior: 'smooth' }); };
  const studio = ctx.data.environments.find((e) => e.key === 'studio');

  return createPortal(
    <div className="zuo-intro" ref={overlay} role="region" aria-label="Opening sequence">
      <Stage tier={ctx.tier} camera={{ position: [0, 0, 16], fov: 45 }} fog={[14, 60]} background="#020203" always onContextLost={finish}>
        <IntroScene state={state} count={s.particles} accent={ctx.data.experience.accent} />
      </Stage>
      <div className="zuo-intro__copy" ref={copy} style={{ transform: 'translateY(12px)' }} aria-hidden="true">
        <p className="zuo-intro__name">{ctx.data.site.name.toUpperCase()}</p>
        <p className="zuo-intro__tag">{ctx.data.site.tagline.toUpperCase()}</p>
        <p className="zuo-intro__disc">{ctx.data.site.disciplines}</p>
      </div>
      <button type="button" className="zuo-btn zuo-btn--ghost zuo-btn--small zuo-intro__skip" onClick={finish}>Skip intro</button>
      <div className="zuo-intro__actions">
        <button type="button" className="zuo-btn" onClick={enter}>Enter the Universe</button>
        {studio && <a className="zuo-btn zuo-btn--ghost" href={studio.url} onClick={() => { try { sessionStorage.setItem(SEEN, '1'); } catch { /* */ } }}>View My Work</a>}
      </div>
      <div className="zuo-intro__progress" ref={bar} />
    </div>,
    document.body,
  );
}
