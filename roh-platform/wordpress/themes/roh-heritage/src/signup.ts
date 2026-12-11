/**
 * Expedition Passport sign-up (roh-passport REST route). Degrades gracefully:
 * if the route is missing or fails, the user is told nothing was stored.
 */
(() => {
	document.querySelectorAll<HTMLFormElement>('form[data-roh-signup]').forEach((form) => {
		let L: Record<string, string> = {};
		try {
			L = JSON.parse(form.dataset.i18n || '{}');
		} catch {
			L = {};
		}
		const status = form.querySelector<HTMLElement>('[role="status"]');
		const say = (msg: string, kind: 'ok' | 'error' | 'info'): void => {
			if (status) {
				status.textContent = msg;
				status.dataset.kind = kind;
			}
		};

		form.addEventListener('submit', async (e: SubmitEvent) => {
			e.preventDefault();
			if (form.dataset.available !== '1') {
				say((L.closed || 'Passport sign-up is not open yet. Nothing was submitted.'), 'info');
				return;
			}
			const data = new FormData(form);
			const email = String(data.get('email') ?? '').trim();
			const updates = data.get('expedition_updates') === '1';
			const releases = data.get('documentary_releases') === '1';
			const emailInput = form.querySelector<HTMLInputElement>('input[name="email"]');
			if (!emailInput || !emailInput.checkValidity() || email === '') {
				say((L.email || 'Please enter a valid email address.'), 'error');
				emailInput?.focus();
				return;
			}
			if (!updates && !releases) {
				say((L.consent || 'Please tick at least one consent box so we know which emails you want.'), 'error');
				form.querySelector<HTMLInputElement>('input[name="expedition_updates"]')?.focus();
				return;
			}
			const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
			if (button) {
				button.disabled = true;
			}
			say((L.sending || 'Sending…'), 'info');
			try {
				const res = await fetch(form.action, {
					method: 'POST',
					credentials: 'same-origin',
					headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': form.dataset.nonce ?? '' },
					body: JSON.stringify({
						email,
						expedition_updates: updates,
						documentary_releases: releases,
						website: String(data.get('website') ?? ''),
					}),
				});
				let body: { message?: string } = {};
				try {
					body = await res.json();
				} catch {
					body = {};
				}
				if (res.ok) {
					say(body.message ?? (L.ok || 'Check your inbox to confirm your passport.'), 'ok');
					form.reset();
				} else if (res.status === 404) {
					say((L.missing || 'Passport sign-up is not available right now. Nothing was stored.'), 'error');
				} else {
					say(body.message ?? (L.failed || 'Sign-up failed. Nothing was stored — please try again later.'), 'error');
				}
			} catch {
				say((L.network || 'Network error. Nothing was stored — please try again later.'), 'error');
			} finally {
				if (button) {
					button.disabled = false;
				}
			}
		});
	});
})();
