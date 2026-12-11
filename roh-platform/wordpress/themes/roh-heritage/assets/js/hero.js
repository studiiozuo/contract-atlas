"use strict";
/**
 * Hero video controls: honours prefers-reduced-motion (no autoplay), exposes
 * pause/play and mute/unmute toggles with aria-pressed state.
 */
(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    document.querySelectorAll('[data-roh-hero]').forEach((hero) => {
        const video = hero.querySelector('video');
        if (!video) {
            return;
        }
        const playBtn = hero.querySelector('[data-roh-hero-play]');
        const muteBtn = hero.querySelector('[data-roh-hero-mute]');
        video.muted = true;
        const render = () => {
            if (playBtn) {
                playBtn.textContent = (video.paused ? playBtn.dataset.labelPlay : playBtn.dataset.labelPause) || '';
                playBtn.setAttribute('aria-pressed', String(video.paused));
            }
            if (muteBtn) {
                muteBtn.textContent = (video.muted ? muteBtn.dataset.labelUnmute : muteBtn.dataset.labelMute) || '';
                muteBtn.setAttribute('aria-pressed', String(video.muted));
            }
        };
        const tryPlay = () => {
            video.play().catch(() => render());
        };
        if (!reduce.matches) {
            tryPlay();
        }
        reduce.addEventListener('change', () => {
            if (reduce.matches) {
                video.pause();
            }
        });
        playBtn === null || playBtn === void 0 ? void 0 : playBtn.addEventListener('click', () => {
            if (video.paused) {
                tryPlay();
            }
            else {
                video.pause();
            }
        });
        muteBtn === null || muteBtn === void 0 ? void 0 : muteBtn.addEventListener('click', () => {
            video.muted = !video.muted;
            render();
        });
        video.addEventListener('play', render);
        video.addEventListener('pause', render);
        render();
    });
})();
