/* ROH EXPEDITION HQ — floor plan interactions (vanilla JS, no build step).
 * Desk state is taken only from GET /roh/v1/admin/agents (real task data). No simulated activity. */
(function () {
	'use strict';
	var cfg = window.ROHHQ || {};
	var agents = {};
	var selected = null;
	var panel = document.getElementById('roh-hq-panel');
	var body = panel ? panel.querySelector('.roh-hq-panel-body') : null;

	function el(tag, text, cls) {
		var n = document.createElement(tag);
		if (text !== undefined && text !== null) { n.textContent = String(text); }
		if (cls) { n.className = cls; }
		return n;
	}
	function index(list) {
		agents = {};
		(list || []).forEach(function (a) { agents[a.key] = a; });
	}
	function pct(rate) { return rate === null || rate === undefined ? '— (no runs yet)' : Math.round(rate * 100) + '%'; }
	function money(minor, cur) { return (cur || 'USD') + ' ' + (Number(minor || 0) / 100).toFixed(2); }

	function paintDesks() {
		document.querySelectorAll('.roh-hq-desk').forEach(function (g) {
			var a = agents[g.getAttribute('data-agent')];
			if (!a) { return; }
			g.classList.remove('is-idle', 'is-working', 'is-blocked');
			g.classList.add('is-' + a.state);
			var st = g.querySelector('.roh-hq-deskstate');
			if (st) { st.textContent = a.state.toUpperCase() + (a.queue_length ? ' · ' + a.queue_length + ' QUEUED' : ''); }
			g.setAttribute('aria-label', a.number + ' ' + a.name + ' — ' + a.state.toUpperCase() + '. Queue ' + a.queue_length + '.');
		});
	}

	function row(dl, label, value) {
		dl.appendChild(el('dt', label));
		var dd = el('dd');
		if (value instanceof Node) { dd.appendChild(value); } else { dd.textContent = value; }
		dl.appendChild(dd);
	}

	function render(key) {
		var a = agents[key];
		if (!a || !body) { return; }
		selected = key;
		document.querySelectorAll('.roh-hq-desk').forEach(function (g) { g.classList.toggle('is-selected', g.getAttribute('data-agent') === key); });
		body.textContent = '';
		body.appendChild(el('span', a.number, 'roh-hq-level-no'));
		body.appendChild(el('h2', a.name));
		body.appendChild(el('p', a.role));
		var dl = el('dl');
		row(dl, 'State', a.state.toUpperCase());
		row(dl, 'Current task', a.current_task ? '#' + a.current_task.id + ' ' + a.current_task.title + ' (' + a.current_task.status + ')' : 'None');
		row(dl, 'Queue', String(a.queue_length));
		row(dl, 'Last activity', a.last_activity ? a.last_activity + ' UTC' : 'No activity recorded');
		row(dl, 'Completion rate', pct(a.completion_rate) + (a.completion_rate !== null ? ' (' + a.runs_completed_30d + ' completed / ' + a.runs_failed_30d + ' failed, 30d)' : ''));
		row(dl, 'Pending approvals', String(a.pending_approvals));
		row(dl, 'Approval gates', a.approval_types && a.approval_types.length ? a.approval_types.join(', ') : 'None — cannot approve anything');
		var b = a.budget_usage || {};
		var budget = 'Run cost ' + money(b.run_cost_minor, b.currency) + ', ' + (b.tokens || 0) + ' tokens (' + (b.period || '') + ')';
		if (a.key === 'creative-studio') {
			budget += '; credits used ' + (b.credits_used || 0) + ' of ' + (b.credits_budget === null || b.credits_budget === undefined ? 'no budget set' : b.credits_budget) + '. ' + (b.higgsfield_note || '');
		}
		row(dl, 'Budget usage', budget);
		var bl = el('ul');
		(a.blockers || []).forEach(function (x) { bl.appendChild(el('li', '#' + x.id + ' ' + x.title + ' — ' + x.status + (x.error ? ': ' + x.error : ''))); });
		row(dl, 'Blockers', (a.blockers || []).length ? bl : 'None');
		var p = a.last_output_preview;
		row(dl, 'Last output', p && p.output_preview ? p.output_preview : 'No output yet');
		var lim = el('ul');
		(a.hard_limits || []).forEach(function (x) { lim.appendChild(el('li', x)); });
		row(dl, 'Hard limits', lim);
		if (a.internal_task_types && a.internal_task_types.length) {
			row(dl, 'Internal tasks', a.internal_task_types.join(', '));
		}
		body.appendChild(dl);
		var links = el('p');
		var t = el('a', 'Task queue'); t.href = cfg.urls.tasks; links.appendChild(t);
		links.appendChild(document.createTextNode(' · '));
		var ap = el('a', 'Approval Center'); ap.href = cfg.urls.approvals; links.appendChild(ap);
		body.appendChild(links);
		panel.hidden = false;
	}

	function load() {
		return fetch(cfg.root + 'agents', { credentials: 'same-origin', headers: { 'X-WP-Nonce': cfg.nonce } })
			.then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); })
			.then(function (data) { index(data.agents); paintDesks(); if (selected) { render(selected); } })
			.catch(function (e) { if (body) { panel.hidden = false; body.textContent = 'Could not load agent data: ' + e.message; } });
	}

	var initial = document.getElementById('roh-hq-initial');
	if (initial) { try { index(JSON.parse(initial.textContent).agents); } catch (e) { /* ignore */ } }

	document.querySelectorAll('.roh-hq-desk').forEach(function (g) {
		g.addEventListener('click', function () { render(g.getAttribute('data-agent')); });
		g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); render(g.getAttribute('data-agent')); } });
	});
	if (panel) {
		panel.querySelector('.roh-hq-panel-close').addEventListener('click', function () { panel.hidden = true; selected = null; document.querySelectorAll('.roh-hq-desk.is-selected').forEach(function (g) { g.classList.remove('is-selected'); }); });
	}
	var btn = document.getElementById('roh-hq-refresh');
	if (btn) { btn.addEventListener('click', load); }
	load();
	setInterval(load, 60000); // Data refresh only; nothing is animated.
})();
