"use strict";
/**
 * Expedition Passport sign-up (roh-passport REST route). Degrades gracefully:
 * if the route is missing or fails, the user is told nothing was stored.
 */
(() => {
    document.querySelectorAll('form[data-roh-signup]').forEach((form) => {
        let L = {};
        try {
            L = JSON.parse(form.dataset.i18n || '{}');
        }
        catch {
            L = {};
        }
        const status = form.querySelector('[role="status"]');
        const say = (msg, kind) => {
            if (status) {
                status.textContent = msg;
                status.dataset.kind = kind;
            }
        };
        form.addEventListener('submit', async (e) => {
            var _a;
            var _b, _c, _d, _e, _f;
            e.preventDefault();
            if (form.dataset.available !== '1') {
                say((L.closed || 'Passport sign-up is not open yet. Nothing was submitted.'), 'info');
                return;
            }
            const data = new FormData(form);
            const email = String((_b = data.get('email')) !== null && _b !== void 0 ? _b : '').trim();
            const updates = data.get('expedition_updates') === '1';
            const releases = data.get('documentary_releases') === '1';
            const emailInput = form.querySelector('input[name="email"]');
            if (!emailInput || !emailInput.checkValidity() || email === '') {
                say((L.email || 'Please enter a valid email address.'), 'error');
                emailInput === null || emailInput === void 0 ? void 0 : emailInput.focus();
                return;
            }
            if (!updates && !releases) {
                say((L.consent || 'Please tick at least one consent box so we know which emails you want.'), 'error');
                (_a = form.querySelector('input[name="expedition_updates"]')) === null || _a === void 0 ? void 0 : _a.focus();
                return;
            }
            const button = form.querySelector('button[type="submit"]');
            if (button) {
                button.disabled = true;
            }
            say((L.sending || 'Sending…'), 'info');
            try {
                const res = await fetch(form.action, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': (_c = form.dataset.nonce) !== null && _c !== void 0 ? _c : '' },
                    body: JSON.stringify({
                        email,
                        expedition_updates: updates,
                        documentary_releases: releases,
                        website: String((_d = data.get('website')) !== null && _d !== void 0 ? _d : ''),
                    }),
                });
                let body = {};
                try {
                    body = await res.json();
                }
                catch {
                    body = {};
                }
                if (res.ok) {
                    say((_e = body.message) !== null && _e !== void 0 ? _e : (L.ok || 'Check your inbox to confirm your passport.'), 'ok');
                    form.reset();
                }
                else if (res.status === 404) {
                    say((L.missing || 'Passport sign-up is not available right now. Nothing was stored.'), 'error');
                }
                else {
                    say((_f = body.message) !== null && _f !== void 0 ? _f : (L.failed || 'Sign-up failed. Nothing was stored — please try again later.'), 'error');
                }
            }
            catch {
                say((L.network || 'Network error. Nothing was stored — please try again later.'), 'error');
            }
            finally {
                if (button) {
                    button.disabled = false;
                }
            }
        });
    });
})();
