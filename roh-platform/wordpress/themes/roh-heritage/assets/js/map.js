"use strict";
(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) {
            node.className = cls;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    };
    const graticule = () => {
        const features = [];
        for (let lng = -180; lng <= 180; lng += 30) {
            const coords = [];
            for (let lat = -80; lat <= 80; lat += 5) {
                coords.push([lng, lat]);
            }
            features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
        }
        for (let lat = -60; lat <= 60; lat += 30) {
            const coords = [];
            for (let lng = -180; lng <= 180; lng += 5) {
                coords.push([lng, lat]);
            }
            features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
        }
        return { type: 'FeatureCollection', features };
    };
    const init = (section) => {
        const dataNode = section.querySelector('script[data-roh-map-data]');
        if (!dataNode) {
            return;
        }
        let payload;
        try {
            payload = JSON.parse(dataNode.textContent || '{}');
        }
        catch {
            return;
        }
        const t = payload.i18n || {};
        const exps = payload.expeditions || [];
        const canvas = section.querySelector('[data-roh-map-canvas]');
        const panel = section.querySelector('[data-roh-map-panel]');
        const form = section.querySelector('[data-roh-map-filters]');
        const count = section.querySelector('[data-roh-map-count]');
        const list = section.querySelector('[data-roh-map-list]');
        if (!canvas || !panel) {
            return;
        }
        const markers = new Map();
        let opener = null;
        let map = null;
        /* ---------- Detail panel ---------- */
        const closePanel = () => {
            panel.hidden = true;
            section.classList.remove('has-panel');
            markers.forEach(({ node }) => node.setAttribute('aria-expanded', 'false'));
            opener === null || opener === void 0 ? void 0 : opener.focus();
        };
        const openPanel = (id, from) => {
            const e = exps.find((x) => x.id === id);
            if (!e) {
                return;
            }
            opener = from;
            panel.replaceChildren();
            panel.style.setProperty('--roh-p1', e.color);
            const close = el('button', 'roh-map__close', '×');
            close.type = 'button';
            close.setAttribute('aria-label', t.close || 'Close');
            close.addEventListener('click', closePanel);
            panel.append(close);
            panel.append(el('p', 'roh-eyebrow', `${e.number} · ${e.country} · ${e.craft}`));
            const h = el('h3', 'roh-map__ptitle', e.title);
            h.id = `${section.dataset.rohMap}-ptitle`;
            panel.setAttribute('aria-labelledby', h.id);
            panel.append(h);
            panel.append(el('p', 'roh-map__region', e.region));
            const badges = el('p', 'roh-map__badges');
            badges.append(el('span', `roh-badge roh-badge--${e.status}`, e.statusLabel));
            badges.append(el('span', 'roh-badge', e.documentary ? t.docYes : t.docNo));
            panel.append(badges);
            const section_ = (title, ...nodes) => {
                const s = el('section', 'roh-map__psec');
                s.append(el('h4', 'roh-map__ph', title), ...nodes);
                panel.append(s);
            };
            section_(t.overview, el('p', 'roh-label roh-label--provisional', t.provisional), el('p', '', e.overview));
            section_(t.premise, el('p', '', e.premise));
            const track = el('div', 'roh-progress__track');
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', '100');
            track.setAttribute('aria-valuenow', String(Math.round(e.pct)));
            track.setAttribute('aria-label', `${e.settled} ${t.settled} ${e.target} ${t.target}`);
            const fill = el('span', 'roh-progress__fill');
            fill.style.width = `${Math.max(0, Math.min(100, e.pct))}%`;
            track.append(fill);
            const ms = el('ol', 'roh-map__ms');
            e.milestones.forEach((m) => {
                const li = el('li', `is-${m.status.replace('_', '-')}`);
                li.append(el('span', 'roh-map__ms-l', `${m.label} · ${m.threshold}`), el('span', `roh-badge roh-badge--ms-${m.status.replace('_', '-')}`, m.statusLabel));
                ms.append(li);
            });
            const nodes = [
                track,
                el('p', 'roh-progress__figures', `${e.settled} ${t.settled} ${e.target} ${t.target}`),
                el('p', 'roh-progress__pending', `+ ${e.pending} ${t.pending}`),
            ];
            if (e.next) {
                nodes.push(el('p', 'roh-next', `${t.next}: ${e.next}`));
            }
            nodes.push(ms);
            if (e.isDemo) {
                nodes.push(el('p', 'roh-label roh-label--demo', t.demo));
            }
            section_(t.funding, ...nodes);
            section_(t.sourcing, el('p', '', e.sourcing));
            section_(t.risk, el('p', '', e.risk), el('p', 'roh-map__travel', e.travel ? t.travelYes : t.travelNo));
            const actions = el('p', 'roh-panel__actions');
            const shop = el('a', 'roh-btn roh-btn--primary', t.shop);
            shop.href = e.shopUrl;
            const view = el('a', 'roh-btn roh-btn--ghost', t.view);
            view.href = e.url;
            actions.append(shop, view);
            panel.append(actions);
            panel.hidden = false;
            section.classList.add('has-panel');
            markers.forEach(({ node }, key) => node.setAttribute('aria-expanded', String(key === id)));
            panel.focus();
            if (map) {
                map.resize();
                map.easeTo({ center: [e.lng, e.lat], duration: reduceMotion ? 0 : 900 });
            }
        };
        panel.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                closePanel();
            }
        });
        /* ---------- List fallback buttons ---------- */
        section.querySelectorAll('[data-roh-map-open]').forEach((btn) => {
            btn.hidden = false;
            btn.addEventListener('click', () => openPanel(btn.dataset.rohMapOpen || '', btn));
        });
        /* ---------- Filters ---------- */
        const apply = () => {
            const f = form ? new FormData(form) : new FormData();
            const v = (k) => { var _a; return String((_a = f.get(k)) !== null && _a !== void 0 ? _a : ''); };
            const visible = exps.filter((e) => (!v('country') || e.country === v('country')) &&
                (!v('continent') || e.continent === v('continent')) &&
                (!v('craft') || e.craft === v('craft')) &&
                (!v('status') || e.status === v('status')) &&
                (!v('band') || e.band === v('band')) &&
                (!v('documentary') || (v('documentary') === 'yes') === e.documentary));
            const ids = new Set(visible.map((e) => e.id));
            markers.forEach(({ marker }, id) => {
                marker.getElement().hidden = !ids.has(id);
            });
            list === null || list === void 0 ? void 0 : list.querySelectorAll('[data-id]').forEach((li) => {
                li.hidden = !ids.has(li.dataset.id || '');
            });
            if (count) {
                count.textContent = visible.length ? (t.count || '%d').replace('%d', String(visible.length)) : t.none;
            }
        };
        if (form) {
            form.hidden = false;
            form.addEventListener('change', apply);
            form.addEventListener('reset', () => window.setTimeout(apply, 0));
            form.addEventListener('submit', (ev) => ev.preventDefault());
        }
        apply();
        /* ---------- Map ---------- */
        const fail = () => {
            section.classList.add('no-map');
            canvas.replaceChildren(el('p', 'roh-map__nomap', t.noMap));
        };
        if (typeof maplibregl === 'undefined' || (typeof maplibregl.supported === 'function' && !maplibregl.supported())) {
            fail();
            return;
        }
        try {
            canvas.setAttribute('role', 'region');
            canvas.setAttribute('aria-label', t.mapLabel || 'Map');
            map = new maplibregl.Map({
                container: canvas,
                style: {
                    version: 8,
                    sources: {
                        land: { type: 'geojson', data: payload.land },
                        borders: { type: 'geojson', data: payload.borders },
                        graticule: { type: 'geojson', data: graticule() },
                    },
                    layers: [
                        { id: 'sea', type: 'background', paint: { 'background-color': '#161614' } },
                        { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': '#8D7653', 'line-opacity': 0.18, 'line-width': 0.6 } },
                        { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#2c2a25' } },
                        { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': '#8D7653', 'line-width': 0.8, 'line-opacity': 0.75 } },
                        { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': '#77716A', 'line-width': 0.5, 'line-opacity': 0.5, 'line-dasharray': [2, 2] } },
                    ],
                },
                center: [95, 30],
                zoom: window.innerWidth < 700 ? 1.6 : 2.4,
                minZoom: 0.8,
                maxZoom: 7,
                attributionControl: false,
                dragRotate: false,
                pitchWithRotate: false,
                renderWorldCopies: false,
            });
            // Exposed for automated QA (pin-position assertions in tests/e2e).
            section.rohMap = map;
            map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Natural Earth (public domain)' }));
            map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
            map.scrollZoom.disable();
            map.touchZoomRotate.disableRotation();
            map.on('error', (ev) => {
                // Data-load errors only; keep the list usable.
                if (ev && ev.error && /webgl/i.test(String(ev.error.message))) {
                    fail();
                }
            });
            map.on('load', () => {
                section.classList.add('map-ready');
                if (exps.length > 1) {
                    const b = new maplibregl.LngLatBounds();
                    exps.forEach((e) => b.extend([e.lng, e.lat]));
                    const pad = canvas.clientWidth < 600 ? 36 : 80;
                    map.fitBounds(b, { padding: { top: pad + 20, bottom: pad, left: pad, right: pad }, maxZoom: 3.6, duration: 0 });
                }
            });
            exps.forEach((e) => {
                // MapLibre positions the marker element with its own absolute positioning and
                // transform, so the element it receives is an unstyled wrapper; all visual styling
                // (and hover motion) lives on the inner button. The wrapper's bottom edge is the
                // tip of the pin's pointer, which is the anchor point.
                const wrap = el('div', 'roh-pin-wrap');
                const node = el('button', 'roh-pin');
                node.type = 'button';
                node.style.setProperty('--roh-pin', e.color);
                node.setAttribute('aria-expanded', 'false');
                // Visible text stays part of the accessible name (WCAG 2.5.3).
                node.append(el('span', 'roh-pin__no', e.number), el('span', 'roh-pin__label', ` ${e.title}`), el('span', 'screen-reader-text', ` — ${e.country}. ${t.pin}`));
                node.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    openPanel(e.id, node);
                });
                wrap.append(node);
                wrap.dataset.id = e.id;
                wrap.dataset.lng = String(e.lng);
                wrap.dataset.lat = String(e.lat);
                const marker = new maplibregl.Marker({ element: wrap, anchor: 'bottom' }).setLngLat([e.lng, e.lat]).addTo(map);
                markers.set(e.id, { marker, node });
            });
            apply();
        }
        catch {
            fail();
        }
    };
    const start = () => document.querySelectorAll('[data-roh-map]').forEach(init);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    }
    else {
        start();
    }
})();
