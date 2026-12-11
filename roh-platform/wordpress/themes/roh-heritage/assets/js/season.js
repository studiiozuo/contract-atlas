/**
 * Season experience: a scroll-driven WebGL journey.
 *
 * - A globe (Natural Earth land drawn to a canvas texture) turns and zooms to each
 *   destination's true lat/lng as its chapter scrolls into view.
 * - The chapter's garments (cut from the founding design boards) float in front as
 *   two-sided 3D pieces: scrolling through a chapter turns them from front to back,
 *   and they can be dragged to spin.
 * - Everything is progressive enhancement. Without WebGL, or with
 *   prefers-reduced-motion, the section stays a static list of chapters with
 *   CSS flip cards. three.js is only fetched when the section approaches the viewport.
 */
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
/** Shortest signed angular difference b - a, in radians. */
const angDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI)
        d -= Math.PI * 2;
    if (d < -Math.PI)
        d += Math.PI * 2;
    return d;
};
function webglAvailable() {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    }
    catch {
        return false;
    }
}
/** Draw an equirectangular texture of the land masses with a faint graticule. */
async function landTexture(url, palette) {
    const W = 2048;
    const H = 1024;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = palette.ocean;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = palette.line;
    g.lineWidth = 1;
    for (let lng = -180; lng <= 180; lng += 15) {
        const x = ((lng + 180) / 360) * W;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, H);
        g.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 15) {
        const y = ((90 - lat) / 180) * H;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
    }
    try {
        const res = await fetch(url);
        const geo = await res.json();
        const feats = geo.type === 'FeatureCollection' ? geo.features : [geo];
        g.fillStyle = palette.land;
        for (const f of feats) {
            const geom = f.geometry || f;
            const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
            for (const poly of polys) {
                g.beginPath();
                for (const ring of poly) {
                    ring.forEach((pt, i) => {
                        const x = ((pt[0] + 180) / 360) * W;
                        const y = ((90 - pt[1]) / 180) * H;
                        if (i === 0)
                            g.moveTo(x, y);
                        else
                            g.lineTo(x, y);
                    });
                    g.closePath();
                }
                g.fill('evenodd');
            }
        }
    }
    catch {
        /* Land layer is decorative; an ocean-and-graticule globe is still usable. */
    }
    // Print-like grain so the globe sits with the acid-washed garments.
    const img = g.getImageData(0, 0, W, H);
    for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 18;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    return c;
}
async function init(section) {
    const canvas = section.querySelector('[data-roh-season-canvas]');
    if (!canvas)
        return;
    const config = JSON.parse(section.dataset.config || '{}');
    const chapters = Array.from(section.querySelectorAll('[data-roh-season-chapter]')).map((el) => ({
        el,
        id: el.dataset.rohSeasonChapter || '',
        lat: parseFloat(el.dataset.lat || '0'),
        lng: parseFloat(el.dataset.lng || '0'),
        palette: JSON.parse(el.dataset.palette || '[]'),
        garments: JSON.parse(el.dataset.garments || '{}'),
    }));
    if (!chapters.length)
        return;
    const THREE = await import(new URL('../vendor/three/three.module.min.js', import.meta.url).href);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 0, 7);
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xfff1dc, 1.6);
    key.position.set(-3, 2.5, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb73c2b, 0.9);
    rim.position.set(4, -1, -3);
    scene.add(rim);
    /* ---------- Globe ---------- */
    const globeAnchor = new THREE.Group(); // screen placement + zoom (position)
    const globeTilt = new THREE.Group(); // latitude (rotation.x)
    const globeSpin = new THREE.Group(); // longitude (rotation.y)
    globeAnchor.add(globeTilt);
    globeTilt.add(globeSpin);
    scene.add(globeAnchor);
    const tex = new THREE.CanvasTexture(await landTexture(config.land || '', { ocean: '#15191c', land: '#cbb58f', line: 'rgba(229,210,177,0.10)' }));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0 }));
    globeSpin.add(globe);
    // Atmosphere: back-face fresnel glow.
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.18, 64, 48), new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color('#d9a066') } },
        vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uColor; varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(uColor, 1.0) * clamp(i, 0.0, 1.0) * 0.9; }',
    }));
    globeAnchor.add(atmo);
    const toVec = (lat, lng, r = 1) => {
        const phi = (lng + 180) * DEG;
        const theta = (90 - lat) * DEG;
        return new THREE.Vector3(-Math.cos(phi) * Math.sin(theta) * r, Math.cos(theta) * r, Math.sin(phi) * Math.sin(theta) * r);
    };
    // Pins.
    const pins = chapters.map((ch) => {
        const group = new THREE.Group();
        const p = toVec(ch.lat, ch.lng, 1.0);
        group.position.copy(p);
        group.lookAt(p.clone().multiplyScalar(2));
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf0e6d2 }));
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 40), new THREE.MeshBasicMaterial({ color: 0xb73c2b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
        ring.position.z = 0.004;
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 8), new THREE.MeshBasicMaterial({ color: 0xf0e6d2, transparent: true, opacity: 0.0 }));
        beam.rotation.x = Math.PI / 2;
        beam.position.z = 0.11;
        group.add(dot, ring, beam);
        globeSpin.add(group);
        return { group, ring, beam, dot };
    });
    // Route: great-circle arcs between consecutive destinations, revealed with scroll.
    const routePts = [];
    for (let i = 0; i < chapters.length - 1; i++) {
        const a = toVec(chapters[i].lat, chapters[i].lng).normalize();
        const b = toVec(chapters[i + 1].lat, chapters[i + 1].lng).normalize();
        const ang = a.angleTo(b);
        const steps = 48;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const v = a
                .clone()
                .multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang))
                .add(b.clone().multiplyScalar(Math.sin(t * ang) / Math.sin(ang)));
            routePts.push(v.multiplyScalar(1.004 + Math.sin(Math.PI * t) * 0.12 * ang));
        }
    }
    const routeGeo = new THREE.BufferGeometry().setFromPoints(routePts);
    const route = new THREE.Line(routeGeo, new THREE.LineBasicMaterial({ color: 0xe5d2b1, transparent: true, opacity: 0.85 }));
    route.geometry.setDrawRange(0, 0);
    globeSpin.add(route);
    const perLeg = 49;
    // Dust: slow particle field for depth.
    const dustN = 420;
    const dustPos = new Float32Array(dustN * 3);
    for (let i = 0; i < dustN; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 16;
        dustPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
        dustPos[i * 3 + 2] = -Math.random() * 8 + 1;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe5d2b1, size: 0.018, transparent: true, opacity: 0.45, depthWrite: false }));
    scene.add(dust);
    /* ---------- Garments ---------- */
    const loader = new THREE.TextureLoader();
    const loadTex = (url) => new Promise((resolve) => {
        if (!url) {
            resolve(null);
            return;
        }
        loader.load(url, (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            resolve(t);
        }, undefined, () => resolve(null));
    });
    const ORDER = ['tee', 'hoodie', 'pants'];
    const HEIGHT = { tee: 0.95, hoodie: 1.35, pants: 1.6 };
    const garmentRoot = new THREE.Group();
    scene.add(garmentRoot);
    let rowWidth = 3; // widest garment row in world units, measured as sets load
    const sets = chapters.map(() => {
        const group = new THREE.Group();
        group.visible = false;
        garmentRoot.add(group);
        return { group, pieces: [], loaded: false };
    });
    const loadSet = async (i) => {
        const set = sets[i];
        if (set.loaded)
            return;
        set.loaded = true;
        const g = chapters[i].garments;
        let x = 0;
        const built = [];
        for (const key of ORDER) {
            if (!g[key])
                continue;
            const [front, back] = await Promise.all([loadTex(g[key].front), loadTex(g[key].back)]);
            if (!front)
                continue;
            const h = HEIGHT[key] || 1.2;
            const aspect = front.image.width / front.image.height;
            const w = h * aspect;
            const pivot = new THREE.Group();
            const mk = (t, flip) => {
                // Unlit, so the board artwork keeps its exact colours.
                const m = new THREE.MeshBasicMaterial({
                    map: t,
                    transparent: true,
                    alphaTest: 0.04,
                    side: THREE.FrontSide,
                });
                const backAspect = t.image.width / t.image.height;
                const mesh = new THREE.Mesh(new THREE.PlaneGeometry(h * backAspect, h), m);
                if (flip) {
                    mesh.rotation.y = Math.PI;
                    mesh.position.z = -0.012;
                }
                pivot.add(mesh);
                return m;
            };
            const mats = [mk(front, false)];
            if (back)
                mats.push(mk(back, true));
            set.group.add(pivot);
            set.pieces.push({ pivot, mats, base: (Math.random() - 0.5) * 0.4, key, baseY: 0 });
            built.push({ pivot, w });
            x += w;
        }
        // Lay out left-to-right, bottoms aligned, with a small overlap.
        const gap = -0.12;
        const total = x + gap * (built.length - 1);
        rowWidth = Math.max(i === 0 ? 0 : rowWidth, total);
        let cx = -total / 2;
        built.forEach((b, k) => {
            b.pivot.position.x = cx + b.w / 2;
            b.pivot.position.z = k === 1 ? 0.25 : 0; // the hoodie steps forward
            cx += b.w + gap;
        });
        // Bottoms aligned to the tallest piece.
        set.pieces.forEach((p) => {
            p.baseY = ((HEIGHT[p.key] || 1.2) - HEIGHT.pants) / 2;
        });
    };
    /* ---------- Layout ---------- */
    let W = 1;
    let H = 1;
    let portrait = false;
    const ndcToWorld = (nx, ny, z) => {
        const dist = camera.position.z - z;
        const halfH = Math.tan((camera.fov * DEG) / 2) * dist;
        return new THREE.Vector3(nx * halfH * camera.aspect, ny * halfH, z);
    };
    const resize = () => {
        const r = canvas.getBoundingClientRect();
        W = Math.max(1, r.width);
        H = Math.max(1, r.height);
        portrait = W / H < 0.9;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    // The stage is display:none until .is-3d is set, so size again whenever the canvas box changes.
    if ('ResizeObserver' in window)
        new ResizeObserver(resize).observe(canvas);
    /* ---------- Scroll → chapter float ---------- */
    const scrollFloat = () => {
        const vh = window.innerHeight;
        const mids = chapters.map((c) => {
            const r = c.el.getBoundingClientRect();
            return r.top + r.height / 2 - vh / 2; // 0 when the chapter is centred
        });
        // Before the first chapter: -1..0 while the intro scrolls away.
        if (mids[0] > 0) {
            const span = Math.max(1, chapters[0].el.getBoundingClientRect().height);
            return clamp(-mids[0] / span, -1, 0);
        }
        for (let i = 0; i < mids.length - 1; i++) {
            if (mids[i + 1] > 0) {
                return i + clamp(-mids[i] / (mids[i + 1] - mids[i]), 0, 1);
            }
        }
        const last = chapters[chapters.length - 1].el.getBoundingClientRect().height;
        return chapters.length - 1 + clamp(-mids[mids.length - 1] / Math.max(1, last), 0, 1);
    };
    /* ---------- Interaction ---------- */
    let dragVel = 0;
    let dragOffset = 0;
    let dragging = false;
    let lastX = 0;
    let pointerX = 0;
    let pointerY = 0;
    const hint = section.querySelector('[data-roh-season-hint]');
    canvas.addEventListener('pointerdown', (e) => {
        dragging = true;
        lastX = e.clientX;
        canvas.setPointerCapture(e.pointerId);
        hint === null || hint === void 0 ? void 0 : hint.classList.add('is-used');
    });
    canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        pointerX = ((e.clientX - r.left) / r.width) * 2 - 1;
        pointerY = ((e.clientY - r.top) / r.height) * 2 - 1;
        if (!dragging)
            return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        dragVel = (dx / W) * 9;
        dragOffset += dragVel;
    });
    const end = () => {
        dragging = false;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => {
        pointerX = 0;
        pointerY = 0;
    });
    // Smooth scroll to chapters from the HUD (Lenis when present, native otherwise).
    const dots = Array.from(section.querySelectorAll('[data-roh-season-dot]'));
    dots.forEach((a) => {
        a.addEventListener('click', (e) => {
            const target = document.getElementById('season-' + (a.dataset.rohSeasonDot || ''));
            if (!target)
                return;
            e.preventDefault();
            const top = target.getBoundingClientRect().top + window.scrollY + target.offsetHeight / 2 - window.innerHeight / 2;
            const lenis = window.rohLenis;
            if (lenis)
                lenis.scrollTo(top, { duration: 1.6 });
            else
                window.scrollTo({ top, behavior: 'smooth' });
            history.replaceState(null, '', '#' + target.id);
        });
    });
    /* ---------- Animation state ---------- */
    const view = { spin: 0, tilt: 0, zoom: 0, f: -1 };
    let active = -1;
    const tint = new THREE.Color('#2a2622');
    const tintTarget = new THREE.Color('#2a2622');
    let running = false;
    let rafId = 0;
    let t0 = performance.now();
    const setActive = (i) => {
        if (i === active)
            return;
        active = i;
        chapters.forEach((c, k) => c.el.classList.toggle('is-active', k === i));
        section.classList.toggle('has-active', i >= 0);
        dots.forEach((d, k) => {
            if (k === i)
                d.setAttribute('aria-current', 'step');
            else
                d.removeAttribute('aria-current');
        });
        if (i >= 0) {
            void loadSet(i);
            if (i + 1 < chapters.length)
                void loadSet(i + 1);
            const pal = chapters[i].palette;
            if (pal[0])
                tintTarget.set(pal[0]).lerp(new THREE.Color('#121210'), 0.35);
        }
    };
    const frame = (now) => {
        rafId = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - t0) / 1000);
        t0 = now;
        const target = scrollFloat();
        view.f = lerp(view.f, target, 1 - Math.exp(-dt * 7));
        const f = view.f;
        const idx = clamp(Math.round(f), 0, chapters.length - 1);
        setActive(f < -0.5 ? -1 : idx);
        // Globe orientation: interpolate between the two nearest destinations.
        const i0 = clamp(Math.floor(f), 0, chapters.length - 1);
        const i1 = clamp(i0 + 1, 0, chapters.length - 1);
        const fr = clamp(f - i0, 0, 1);
        const e = smooth(fr);
        const facing = (c) => {
            const p = toVec(c.lat, c.lng);
            return { spin: -Math.atan2(p.x, p.z), tilt: c.lat * DEG };
        };
        const a = facing(chapters[i0]);
        const b = facing(chapters[i1]);
        let spinT = a.spin + angDiff(a.spin, b.spin) * e;
        let tiltT = lerp(a.tilt, b.tilt, e);
        if (f < 0) {
            // Intro: the globe idles in a slow turn, easing into the first destination.
            const idle = now * 0.00012;
            const k = smooth(clamp(f + 1, 0, 1));
            spinT = a.spin + angDiff(a.spin, idle) * (1 - k);
            tiltT = lerp(0.25, a.tilt, k);
        }
        view.spin += angDiff(view.spin, spinT) * (1 - Math.exp(-dt * 6));
        view.tilt = lerp(view.tilt, tiltT, 1 - Math.exp(-dt * 6));
        globeSpin.rotation.y = view.spin;
        globeTilt.rotation.x = view.tilt;
        // Zoom: close on a destination, pulled back while travelling between them.
        const travel = f < 0 ? 1 : Math.sin(Math.PI * fr);
        const zoomT = f < 0 ? lerp(-0.6, 1.0, smooth(clamp(f + 1, 0, 1))) : 1.0 - travel * 0.9;
        view.zoom = lerp(view.zoom, zoomT, 1 - Math.exp(-dt * 5));
        // Placement: desktop globe right of centre; portrait globe on top.
        const gp = portrait ? ndcToWorld(0, 0.64, view.zoom * 0.5) : ndcToWorld(0.42, 0.2, view.zoom);
        globeAnchor.position.copy(gp);
        const gs = portrait ? 0.5 : 0.82;
        globeAnchor.scale.setScalar(gs);
        // Route reveal up to the current position.
        const legs = clamp(f, 0, chapters.length - 1);
        route.geometry.setDrawRange(0, Math.floor(legs * perLeg));
        pins.forEach((p, k) => {
            const on = k === active;
            const pulse = on ? 1 + 0.35 * Math.sin(now * 0.004) : 0.8;
            p.ring.scale.setScalar(pulse);
            p.ring.material.opacity = on ? 0.95 : 0.45;
            p.beam.material.opacity = lerp(p.beam.material.opacity, on ? 0.9 : 0, 0.1);
        });
        // Garments: active set fades and rises in; turn front→back across the chapter.
        dragVel *= 0.92;
        if (!dragging)
            dragOffset += dragVel * 0.2;
        // Front faces the viewer as the chapter centres; scrolling on turns the pieces to show the back.
        const within = clamp(f - idx + 0.5, 0, 1); // 0 entering, 0.5 centred, 1 leaving
        const turn = within < 0.5 ? (within - 0.5) * 0.9 : smooth(clamp((within - 0.55) / 0.4, 0, 1)) * Math.PI;
        const gz = 2.2;
        const gpos = portrait ? ndcToWorld(0, 0.14, gz) : ndcToWorld(0.4, -0.34, gz);
        garmentRoot.position.copy(gpos);
        const halfW = Math.tan((camera.fov * DEG) / 2) * (camera.position.z - gz) * camera.aspect;
        const fit = ((portrait ? 0.96 : 0.52) * 2 * halfW) / Math.max(0.1, rowWidth);
        garmentRoot.scale.setScalar(Math.min(portrait ? 1.0 : 0.78, fit));
        garmentRoot.rotation.x = lerp(garmentRoot.rotation.x, pointerY * 0.08, 0.06);
        garmentRoot.rotation.y = lerp(garmentRoot.rotation.y, pointerX * 0.14, 0.06);
        sets.forEach((s, k) => {
            const d = f < -0.5 ? 2 : Math.abs(f - k);
            const vis = clamp(1 - d * 2.2, 0, 1);
            s.group.visible = vis > 0.01 && s.pieces.length > 0;
            if (!s.group.visible)
                return;
            s.group.position.y = (1 - vis) * -0.6;
            s.group.position.x = (k - f) * 1.4;
            s.pieces.forEach((p, j) => {
                p.pivot.rotation.y = turn + dragOffset + p.base + Math.sin(now * 0.0006 + j) * 0.06;
                p.pivot.position.y = p.baseY + Math.sin(now * 0.0011 + j * 1.7) * 0.025;
                p.mats.forEach((m) => {
                    m.opacity = vis;
                });
            });
        });
        // Atmosphere and tint follow the chapter palette.
        tint.lerp(tintTarget, 0.04);
        atmo.material.uniforms.uColor.value.lerp(tintTarget.clone().lerp(new THREE.Color('#d9a066'), 0.5), 0.04);
        section.style.setProperty('--roh-season-tint', '#' + tint.getHexString());
        dust.rotation.y += dt * 0.01;
        renderer.render(scene, camera);
    };
    const start = () => {
        if (running)
            return;
        running = true;
        t0 = performance.now();
        rafId = requestAnimationFrame(frame);
    };
    const stop = () => {
        running = false;
        cancelAnimationFrame(rafId);
    };
    new IntersectionObserver((entries) => {
        entries.forEach((en) => (en.isIntersecting && !document.hidden ? start() : stop()));
    }).observe(section);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden)
            stop();
        else if (section.getBoundingClientRect().bottom > 0 && section.getBoundingClientRect().top < window.innerHeight)
            start();
    });
    await loadSet(0);
    section.classList.add('is-3d');
    resize();
    section.rohSeason = { scene, camera, renderer, chapters, view };
}
(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sections = Array.from(document.querySelectorAll('[data-roh-season]'));
    if (!sections.length || reduce.matches || !webglAvailable()) {
        return;
    }
    sections.forEach((section) => {
        const io = new IntersectionObserver((entries, obs) => {
            if (entries.some((e) => e.isIntersecting)) {
                obs.disconnect();
                init(section).catch(() => section.classList.remove('is-3d'));
            }
        }, { rootMargin: '600px 0px' });
        io.observe(section);
    });
})();
export {};
