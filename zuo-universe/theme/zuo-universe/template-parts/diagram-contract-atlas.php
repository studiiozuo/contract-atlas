<?php
/**
 * Contract Atlas architecture diagram (inline SVG, accessible).
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
?>
<figure class="zuo-diagram">
	<svg viewBox="0 0 960 360" role="img" aria-labelledby="zuo-dg-t zuo-dg-d">
		<title id="zuo-dg-t">Contract Atlas architecture</title>
		<desc id="zuo-dg-d">Public data sources feed scout agents. A job queue run by the Atlas Commander orchestrator routes work to analyst and drafting agents, which write to a Supabase database. The founder reviews everything in an approvals queue before anything is sent.</desc>
		<defs><marker id="zuo-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" fill="#8c93a1"/></marker></defs>
		<g font-family="JetBrains Mono, monospace" font-size="12" fill="#d9dde5">
			<g class="zuo-dg-col"><text x="20" y="28" fill="#8c93a1">PUBLIC SOURCES</text>
				<rect x="20" y="44" width="170" height="44" rx="6"/><text x="34" y="71">SAM.gov API</text>
				<rect x="20" y="100" width="170" height="44" rx="6"/><text x="34" y="127">USAspending API</text>
				<rect x="20" y="156" width="170" height="44" rx="6"/><text x="34" y="183">Solicitation docs</text></g>
			<g class="zuo-dg-col"><text x="250" y="28" fill="#8c93a1">SCOUTS</text>
				<rect x="250" y="44" width="170" height="44" rx="6"/><text x="264" y="71">Federal / Defense</text>
				<rect x="250" y="100" width="170" height="44" rx="6"/><text x="264" y="127">Award intel</text>
				<rect x="250" y="156" width="170" height="44" rx="6"/><text x="264" y="183">Document intel</text></g>
			<g class="zuo-dg-core"><rect x="480" y="80" width="190" height="84" rx="8"/><text x="496" y="114">Atlas Commander</text><text x="496" y="136" fill="#8c93a1">job queue · budgets</text></g>
			<g class="zuo-dg-col"><text x="730" y="28" fill="#8c93a1">ANALYSTS &amp; DRAFTERS</text>
				<rect x="730" y="44" width="200" height="44" rx="6"/><text x="744" y="71">Eligibility · Risk</text>
				<rect x="730" y="100" width="200" height="44" rx="6"/><text x="744" y="127">Financial model</text>
				<rect x="730" y="156" width="200" height="44" rx="6"/><text x="744" y="183">Proposal · Outreach</text></g>
			<g class="zuo-dg-core"><rect x="250" y="270" width="420" height="56" rx="8"/><text x="266" y="303">Supabase · sourced records · citations</text></g>
			<g class="zuo-dg-human"><rect x="730" y="270" width="200" height="56" rx="8"/><text x="744" y="295">Founder approval</text><text x="744" y="314" fill="#8c93a1">nothing sends without it</text></g>
		</g>
		<g stroke="#8c93a1" stroke-width="1.2" fill="none" marker-end="url(#zuo-ar)">
			<path d="M190 66h56M190 122h56M190 178h56"/><path d="M420 66q40 0 58 40M420 122h58M420 178q40 0 58-30"/>
			<path d="M670 110h56M670 122q30 0 58 0M670 134q40 10 58 44"/><path d="M575 164v102"/><path d="M830 200v66"/>
		</g>
	</svg>
	<figcaption class="zuo-muted zuo-small"><?php esc_html_e( 'Real working system: structure taken from the Contract Atlas codebase. No credentials, client data or internal configuration are shown.', 'zuo-universe' ); ?></figcaption>
</figure>
