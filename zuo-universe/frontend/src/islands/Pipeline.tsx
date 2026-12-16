import { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/prefs';
import type { IslandProps } from './context';

/** Enhances the server-rendered pipeline: a light pulse travels stage to stage. */
export function Pipeline({ ctx }: IslandProps) {
  const ran = useRef(false);
  useEffect(() => {
    const stages = Array.from(ctx.el.querySelectorAll<HTMLElement>('.zuo-pipeline__stage'));
    if (reducedMotion() || !stages.length || ran.current) return;
    ran.current = true;
    let i = 0;
    let timer = 0;
    const step = () => {
      stages.forEach((s, k) => s.classList.toggle('is-lit', k === i));
      i = (i + 1) % (stages.length + 2);
      timer = window.setTimeout(step, 650);
    };
    const io = new IntersectionObserver(([e]) => {
      window.clearTimeout(timer);
      if (e.isIntersecting) step();
    });
    io.observe(ctx.el);
    return () => { io.disconnect(); window.clearTimeout(timer); };
  }, [ctx.el]);
  return null;
}
