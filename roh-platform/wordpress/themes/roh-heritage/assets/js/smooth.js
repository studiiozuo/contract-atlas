"use strict";
/**
 * Site-wide smooth scrolling (Lenis, vendored) and scroll reveals.
 * Disabled entirely when the visitor prefers reduced motion; content is
 * never hidden unless this script has run (reveal styles key off .roh-reveal-on).
 */
(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduce.matches) {
        return;
    }
    const L = window.Lenis;
    if (typeof L === 'function') {
        const lenis = new L({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true, syncTouch: false });
        window.rohLenis = lenis;
        const raf = (t) => {
            lenis.raf(t);
            requestAnimationFrame(raf);
        };
        requestAnimationFrame(raf);
        // In-page anchors glide instead of jumping.
        document.addEventListener('click', (e) => {
            var _a, _b;
            const a = (_b = (_a = e.target) === null || _a === void 0 ? void 0 : _a.closest) === null || _b === void 0 ? void 0 : _b.call(_a, 'a[href^="#"]');
            if (!a || a.hasAttribute('data-roh-season-dot') || a.getAttribute('href') === '#')
                return;
            const el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
            if (!el)
                return;
            e.preventDefault();
            lenis.scrollTo(el, { offset: -70, duration: 1.4 });
            if (el.hasAttribute('tabindex') || /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
                el.focus({ preventScroll: true });
            }
            history.replaceState(null, '', a.hash);
        });
        reduce.addEventListener('change', () => {
            if (reduce.matches)
                lenis.destroy();
        });
    }
    if (!('IntersectionObserver' in window))
        return;
    const targets = document.querySelectorAll('.roh-section .roh-section-head, .roh-panel, .roh-product-card, .roh-milestones li, .roh-how li, .roh-relic-card, .roh-season__card');
    document.documentElement.classList.add('roh-reveal-on');
    const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
            if (en.isIntersecting) {
                en.target.classList.add('is-in');
                io.unobserve(en.target);
            }
        });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    targets.forEach((t) => {
        // Anything already on screen is shown immediately (no flash on load).
        if (t.getBoundingClientRect().top < window.innerHeight)
            t.classList.add('is-in');
        else
            io.observe(t);
    });
})();
