"use strict";
/**
 * Garment flip cards: the button turns a piece to show its back, and on
 * hover-capable pointers the card tilts in 3D towards the cursor.
 */
(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    document.addEventListener('click', (e) => {
        var _a, _b;
        const btn = (_b = (_a = e.target) === null || _a === void 0 ? void 0 : _a.closest) === null || _b === void 0 ? void 0 : _b.call(_a, '.roh-garment__flip');
        if (!btn)
            return;
        const piece = btn.closest('[data-roh-garment]');
        if (!piece)
            return;
        const flipped = piece.classList.toggle('is-flipped');
        btn.setAttribute('aria-pressed', String(flipped));
        const label = flipped ? btn.dataset.labelBack : btn.dataset.labelFront;
        const sr = btn.querySelector('.screen-reader-text');
        btn.textContent = label || '';
        if (sr)
            btn.appendChild(sr);
    });
    if (reduce || !fine)
        return;
    document.querySelectorAll('[data-roh-garment]').forEach((piece) => {
        const card = piece.querySelector('.roh-garment__card');
        if (!card)
            return;
        piece.addEventListener('pointermove', (e) => {
            const r = piece.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            card.style.setProperty('--roh-tilt-y', (x * 18).toFixed(2) + 'deg');
            card.style.setProperty('--roh-tilt-x', (-y * 12).toFixed(2) + 'deg');
        });
        piece.addEventListener('pointerleave', () => {
            card.style.setProperty('--roh-tilt-y', '0deg');
            card.style.setProperty('--roh-tilt-x', '0deg');
        });
    });
})();
