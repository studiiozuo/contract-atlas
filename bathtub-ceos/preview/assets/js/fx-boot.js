/* ==========================================================================
   BATHTUB CEOs — deferred loader for the WebGL extras.
   three.js is ~675 KB, so neither 3D module is fetched during page load:
   - the 3D logo loads right after the page's load event,
     and only once a [data-logo3d] host is near the viewport (the SVG mark
     inside each host shows until then);
   - the Nexus effects load only on the ULTRA tier, without reduced motion.
   No WebGL, Save-Data or very slow connections → nothing is fetched.
   ========================================================================== */
const conn = navigator.connection || {};
const lean = conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
// Start right after the load event (not on idle: the intro animation keeps
// the main thread busy, and the 3D mark should join the intro while it plays).
const afterLoad = (fn) => (document.readyState === "complete" ? setTimeout(fn, 0) : addEventListener("load", () => setTimeout(fn, 0), { once: true }));

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch { return false; }
}

if (!lean && webglOK()) {
  afterLoad(() => {
    // 3D logo: import only when a host is about to be seen.
    // The lite tier (low-end phones, Save-Data, reduced motion) keeps the SVG mark.
    const hosts = document.documentElement.dataset.tier === "lite" ? [] : [...document.querySelectorAll("[data-logo3d]")];
    if (hosts.length) {
      let started = false;
      const io = new IntersectionObserver((entries) => {
        if (started || !entries.some((e) => e.isIntersecting)) return;
        started = true; io.disconnect();
        import("bc-logo3d").catch(() => {});
      }, { rootMargin: "300px" });
      hosts.forEach((h) => io.observe(h));
    }

    // Nexus effects: ULTRA tier only; re-check when the tier changes.
    let fx = false;
    const maybeFx = () => {
      if (fx || reduced.matches || document.documentElement.dataset.tier !== "ultra") return;
      if (!document.querySelector("canvas[data-nx-fx]")) return;
      fx = true;
      import("bc-nexus-fx").catch(() => {}); // it mounts itself on import
    };
    maybeFx();
    document.addEventListener("bc:tier", maybeFx);
  });
}
