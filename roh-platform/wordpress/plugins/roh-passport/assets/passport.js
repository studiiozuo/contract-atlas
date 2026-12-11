/* THE ROH EXPEDITION PASSPORT — progressive enhancement for signup, votes and preferences. */
(function () {
	'use strict';
	var cfg = window.ROHPassport || {};
	function call(path, body) {
		var headers = { 'Content-Type': 'application/json' };
		if (cfg.nonce) { headers['X-WP-Nonce'] = cfg.nonce; }
		return fetch(cfg.root + path, { method: 'POST', credentials: 'same-origin', headers: headers, body: JSON.stringify(body) })
			.then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); });
	}
	function status(el, msg) { var s = el.querySelector('.roh-pp-status'); if (s) { s.textContent = msg; } }

	document.querySelectorAll('[data-roh-signup]').forEach(function (form) {
		form.addEventListener('submit', function (e) {
			e.preventDefault();
			var fd = new FormData(form);
			call('signup', {
				email: String(fd.get('email') || ''),
				website: String(fd.get('website') || ''),
				expedition_updates: fd.get('expedition_updates') === '1',
				documentary_releases: fd.get('documentary_releases') === '1'
			}).then(function (res) { status(form, res.data.message || 'Something went wrong.'); })
			  .catch(function () { status(form, 'Network error. Please try again.'); });
		});
	});

	document.querySelectorAll('[data-roh-prefs]').forEach(function (form) {
		form.addEventListener('submit', function (e) {
			e.preventDefault();
			var fd = new FormData(form);
			call('preferences', {
				expedition_updates: fd.get('expedition_updates') === '1',
				documentary_releases: fd.get('documentary_releases') === '1',
				milestone_expeditions: fd.getAll('milestone_expeditions[]').map(String)
			}).then(function (res) { status(form, res.ok ? 'Preferences saved.' : (res.data.message || 'Could not save.')); })
			  .catch(function () { status(form, 'Network error. Please try again.'); });
		});
	});

	document.querySelectorAll('[data-roh-vote]').forEach(function (btn) {
		btn.addEventListener('click', function () {
			var page = btn.closest('.roh-pp-page');
			call('vote', { proposal: btn.getAttribute('data-roh-vote') }).then(function (res) {
				status(page, res.ok ? 'Thank you — your vote is recorded.' : (res.data.message || 'Could not vote.'));
				if (res.ok) { page.querySelectorAll('[data-roh-vote]').forEach(function (b) { b.disabled = true; }); }
			});
		});
	});
})();
