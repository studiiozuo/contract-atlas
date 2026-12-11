/**
 * ROH primary navigation: hamburger toggle + disclosure submenus.
 * Without this script every link stays reachable (see CSS fallbacks).
 */
(() => {
	const root = document.documentElement;
	root.classList.add('roh-js');

	const nav = document.querySelector<HTMLElement>('[data-roh-nav]');
	const toggle = document.querySelector<HTMLButtonElement>('.roh-nav-toggle');
	if (!nav) {
		return;
	}
	const mq = window.matchMedia('(min-width: 1100px)');
	const disclosures = Array.from(nav.querySelectorAll<HTMLButtonElement>('.roh-nav__disclosure'));

	const subFor = (btn: HTMLButtonElement): HTMLElement | null => {
		const id = btn.getAttribute('aria-controls');
		return id ? document.getElementById(id) : null;
	};

	const setSub = (btn: HTMLButtonElement, open: boolean): void => {
		btn.setAttribute('aria-expanded', String(open));
		const sub = subFor(btn);
		if (sub) {
			sub.hidden = !open;
		}
	};

	const closeAll = (except?: HTMLButtonElement): void => {
		disclosures.forEach((b) => {
			if (b !== except) {
				setSub(b, false);
			}
		});
	};

	const toggleText = toggle?.querySelector<HTMLElement>('.roh-nav-toggle__text') ?? null;
	const setMenu = (open: boolean): void => {
		if (!toggle) {
			return;
		}
		toggle.setAttribute('aria-expanded', String(open));
		if (toggleText) {
			toggleText.textContent = (open ? toggle.dataset.labelClose : toggle.dataset.labelOpen) || toggleText.textContent;
		}
		if (open) {
			const bar = toggle.closest<HTMLElement>('.roh-masthead__bar');
			nav.style.setProperty('--roh-nav-top', `${Math.round(bar ? bar.getBoundingClientRect().bottom : 60)}px`);
		}
		nav.classList.toggle('is-open', open);
		root.classList.toggle('roh-menu-open', open);
		if (!open) {
			closeAll();
		}
	};

	const syncMode = (): void => {
		if (toggle) {
			toggle.hidden = mq.matches;
		}
		if (mq.matches) {
			setMenu(false);
			nav.classList.remove('is-collapsible');
		} else {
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

	toggle?.addEventListener('click', () => {
		const open = toggle.getAttribute('aria-expanded') !== 'true';
		setMenu(open);
		if (open) {
			nav.querySelector<HTMLElement>('a, button')?.focus();
		}
	});

	document.addEventListener('keydown', (e: KeyboardEvent) => {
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

	document.addEventListener('click', (e: MouseEvent) => {
		if (mq.matches && !nav.contains(e.target as Node)) {
			closeAll();
		}
	});

	nav.addEventListener('focusout', (e: FocusEvent) => {
		if (mq.matches && !nav.contains(e.relatedTarget as Node | null)) {
			closeAll();
		}
	});

	mq.addEventListener('change', syncMode);
	syncMode();
})();
