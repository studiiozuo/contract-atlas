"use strict";
/**
 * ROH primary navigation: hamburger toggle + disclosure submenus.
 * Without this script every link stays reachable (see CSS fallbacks).
 */
(() => {
    var _a;
    const root = document.documentElement;
    root.classList.add('roh-js');
    const nav = document.querySelector('[data-roh-nav]');
    const toggle = document.querySelector('.roh-nav-toggle');
    if (!nav) {
        return;
    }
    const mq = window.matchMedia('(min-width: 1100px)');
    const disclosures = Array.from(nav.querySelectorAll('.roh-nav__disclosure'));
    const subFor = (btn) => {
        const id = btn.getAttribute('aria-controls');
        return id ? document.getElementById(id) : null;
    };
    const setSub = (btn, open) => {
        btn.setAttribute('aria-expanded', String(open));
        const sub = subFor(btn);
        if (sub) {
            sub.hidden = !open;
        }
    };
    const closeAll = (except) => {
        disclosures.forEach((b) => {
            if (b !== except) {
                setSub(b, false);
            }
        });
    };
    const toggleText = (_a = toggle === null || toggle === void 0 ? void 0 : toggle.querySelector('.roh-nav-toggle__text')) !== null && _a !== void 0 ? _a : null;
    const setMenu = (open) => {
        if (!toggle) {
            return;
        }
        toggle.setAttribute('aria-expanded', String(open));
        if (toggleText) {
            toggleText.textContent = (open ? toggle.dataset.labelClose : toggle.dataset.labelOpen) || toggleText.textContent;
        }
        if (open) {
            const bar = toggle.closest('.roh-masthead__bar');
            nav.style.setProperty('--roh-nav-top', `${Math.round(bar ? bar.getBoundingClientRect().bottom : 60)}px`);
        }
        nav.classList.toggle('is-open', open);
        root.classList.toggle('roh-menu-open', open);
        if (!open) {
            closeAll();
        }
    };
    const syncMode = () => {
        if (toggle) {
            toggle.hidden = mq.matches;
        }
        if (mq.matches) {
            setMenu(false);
            nav.classList.remove('is-collapsible');
        }
        else {
            nav.classList.add('is-collapsible');
        }
    };
    disclosures.forEach((btn) => {
        setSub(btn, false);
        btn.addEventListener('click', () => {
            const open = btn.getAttribute('aria-expanded') !== 'true';
            closeAll(btn);
            setSub(btn, open);
        });
    });
    toggle === null || toggle === void 0 ? void 0 : toggle.addEventListener('click', () => {
        var _a;
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        setMenu(open);
        if (open) {
            (_a = nav.querySelector('a, button')) === null || _a === void 0 ? void 0 : _a.focus();
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') {
            return;
        }
        const openBtn = disclosures.find((b) => b.getAttribute('aria-expanded') === 'true');
        if (openBtn) {
            setSub(openBtn, false);
            openBtn.focus();
            return;
        }
        if (toggle && toggle.getAttribute('aria-expanded') === 'true') {
            setMenu(false);
            toggle.focus();
        }
    });
    document.addEventListener('click', (e) => {
        if (mq.matches && !nav.contains(e.target)) {
            closeAll();
        }
    });
    nav.addEventListener('focusout', (e) => {
        if (mq.matches && !nav.contains(e.relatedTarget)) {
            closeAll();
        }
    });
    mq.addEventListener('change', syncMode);
    syncMode();
})();
