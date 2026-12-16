import { reducedMotion, onPrefs } from './prefs';

/**
 * Lenis smooth scrolling + GSAP ScrollTrigger reveals. Loaded lazily; skipped
 * entirely for reduced motion (content is visible by default without JS).
 */
export async function initMotion(): Promise<void> {
  const reveal = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (reducedMotion()) {
    document.documentElement.classList.add('zuo-no-reveal');
    return;
  }
  // Reveal via IntersectionObserver: cheap, and robust if GSAP fails to load.
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        (e.target as HTMLElement).classList.add('is-in');
        io.unobserve(e.target);
      }
    }),
    { rootMargin: '0px 0px -8% 0px' },
  );
  reveal.forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    io.observe(el);
  });

  const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
    import('lenis'),
    import('gsap'),
    import('gsap/ScrollTrigger'),
  ]);
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ duration: 1.1, smoothWheel: true, syncTouch: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  // Anchor links go through Lenis so the offset for the fixed header is respected.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a[href*="#"]') as HTMLAnchorElement | null;
    if (!a || a.origin !== location.origin || a.pathname !== location.pathname || !a.hash) return;
    const target = document.querySelector(a.hash);
    if (!target) return;
    e.preventDefault();
    lenis.scrollTo(target as HTMLElement, { offset: -80 });
    history.pushState(null, '', a.hash);
  });

  // Cinematic parallax on hero copy.
  document.querySelectorAll<HTMLElement>('.zuo-hero__content, .zuo-envhero__content').forEach((el) => {
    gsap.to(el, { yPercent: -12, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top top', end: 'bottom top', scrub: true } });
  });

  onPrefs((p) => {
    if (p.motion === 'reduced') {
      lenis.destroy();
      ScrollTrigger.getAll().forEach((s) => s.kill());
      document.documentElement.classList.add('zuo-no-reveal');
    }
  });
}
