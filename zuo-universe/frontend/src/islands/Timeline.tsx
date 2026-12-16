import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../lib/prefs';
import type { IslandProps } from './context';

/**
 * Horizontal timeline: drag to scroll, prev/next buttons, progress rail and
 * a GSAP-driven parallax on each card as it crosses the viewport.
 */
export function Timeline({ ctx }: IslandProps) {
  const track = useRef<HTMLOListElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // The server-rendered list stays in place; this island only adds controls after it.
    const ol = ctx.el.querySelector<HTMLOListElement>('.zuo-timeline__track');
    if (!ol) return;
    track.current = ol;
    const onScroll = () => setProgress(ol.scrollLeft / Math.max(1, ol.scrollWidth - ol.clientWidth));
    ol.addEventListener('scroll', onScroll, { passive: true });
    // Drag-to-scroll for mouse users.
    let down: { x: number; left: number } | null = null;
    const pd = (e: PointerEvent) => { if (e.pointerType === 'mouse') down = { x: e.clientX, left: ol.scrollLeft }; };
    const pm = (e: PointerEvent) => { if (down) ol.scrollLeft = down.left - (e.clientX - down.x); };
    const pu = () => { down = null; };
    ol.addEventListener('pointerdown', pd);
    window.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);

    let kill = () => {};
    if (!reducedMotion()) {
      void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
        gsap.registerPlugin(ScrollTrigger);
        const tw = gsap.from(ol.children, { y: 40, opacity: 0, stagger: 0.08, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: ol, start: 'top 80%' } });
        kill = () => { tw.scrollTrigger?.kill(); tw.kill(); };
      });
    }
    return () => {
      ol.removeEventListener('scroll', onScroll);
      ol.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
      kill();
    };
  }, [ctx.el]);

  const by = (dir: number) => {
    const ol = track.current;
    if (!ol) return;
    const card = ol.querySelector('li');
    ol.scrollBy({ left: dir * ((card?.clientWidth ?? 300) + 18), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <div className="zuo-wrap">
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" className="zuo-iconbtn" onClick={() => by(-1)} aria-label="Previous chapter">←</button>
        <div className="zuo-cc__bar" style={{ flex: 1 }} aria-hidden="true"><span style={{ width: `${Math.max(4, progress * 100)}%` }} /></div>
        <button type="button" className="zuo-iconbtn" onClick={() => by(1)} aria-label="Next chapter">→</button>
      </div>
    </div>
  );
}
