<?php
/**
 * World expedition map. Data is server-rendered into a JSON script tag and an
 * accessible list (which also serves as the no-JS / no-WebGL fallback).
 * MapLibre + map.js are only enqueued when this block renders.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

wp_enqueue_style( 'maplibre-gl' );
wp_enqueue_script( 'roh-theme-map' );

$roh_uid  = wp_unique_id( 'roh-map-' );
$roh_exps = roh_theme_expeditions();
$roh_demo = false;
$roh_rows = array();
$roh_band = static function ( float $pct ): string {
	if ( $pct < 25 ) {
		return '0-25';
	}
	if ( $pct < 50 ) {
		return '25-50';
	}
	if ( $pct < 75 ) {
		return '50-75';
	}
	return '75-100';
};
foreach ( $roh_exps as $roh_e ) {
	$roh_f    = roh_theme_funding( $roh_e['id'] );
	$roh_demo = $roh_demo || $roh_f['is_demo'];
	$roh_ep   = roh_theme_episode_for( $roh_e['id'] );
	$roh_ms   = array();
	foreach ( roh_theme_milestones( $roh_e['id'] ) as $roh_m ) {
		$roh_ms[] = array(
			'label'     => $roh_m['label'],
			'threshold' => roh_theme_money( $roh_m['threshold'], $roh_f['currency'] ),
			'status'    => $roh_m['status'],
			'statusLabel' => roh_theme_milestone_status_label( $roh_m['status'] ),
		);
	}
	$roh_rows[] = array(
		'id'            => $roh_e['id'],
		'number'        => $roh_e['number'],
		'title'         => $roh_e['title'],
		'country'       => $roh_e['country'],
		'continent'     => $roh_e['continent'],
		'region'        => $roh_e['region_label'],
		'lat'           => (float) $roh_e['lat'],
		'lng'           => (float) $roh_e['lng'],
		'craft'         => $roh_e['craft_category'],
		'status'        => $roh_e['status'],
		'statusLabel'   => roh_theme_status_label( $roh_e['status'] ),
		'color'         => $roh_e['palette'][0] ?? '#B73C2B',
		'premise'       => $roh_e['documentary_premise'],
		'overview'      => $roh_e['heritage_overview'],
		'sourcing'      => $roh_e['sourcing_plan'],
		'risk'          => $roh_e['risk_notes'],
		'riskLevel'     => $roh_e['risk_level'],
		'travel'        => (bool) $roh_e['travel_authorized'],
		'documentary'   => (bool) $roh_e['documentary_available'] || ( $roh_ep && roh_theme_episode_released( $roh_ep ) ),
		'episodeStatus' => $roh_ep ? $roh_ep['production_status'] : '',
		'url'           => $roh_e['url'],
		'shopUrl'       => roh_theme_url( 'shop', $roh_e['collection_slug'] ),
		'pct'           => (float) $roh_f['progress_pct'],
		'band'          => $roh_band( (float) $roh_f['progress_pct'] ),
		'settled'       => roh_theme_money( $roh_f['allocated_settled'], $roh_f['currency'] ),
		'pending'       => roh_theme_money( $roh_f['allocated_pending'], $roh_f['currency'] ),
		'target'        => roh_theme_money( $roh_f['budget_target'], $roh_f['currency'] ),
		'next'          => is_array( $roh_f['next_milestone'] ) ? (string) ( $roh_f['next_milestone']['label'] ?? '' ) : '',
		'milestones'    => $roh_ms,
		'isDemo'        => (bool) $roh_f['is_demo'],
	);
}

$roh_opts = static function ( string $key ) use ( $roh_rows ): array {
	$v = array_values( array_unique( array_filter( array_map( static fn( $r ) => (string) $r[ $key ], $roh_rows ) ) ) );
	sort( $v );
	return $v;
};
$roh_payload = array(
	'expeditions' => $roh_rows,
	'land'        => get_theme_file_uri( 'assets/data/land-50m.geojson' ),
	'borders'     => get_theme_file_uri( 'assets/data/borders-110m.geojson' ),
	'i18n'        => array(
		'overview'    => __( 'Heritage overview', 'roh-heritage' ),
		'provisional' => __( 'Provisional — pending cultural research review', 'roh-heritage' ),
		'premise'     => __( 'Documentary concept', 'roh-heritage' ),
		'funding'     => __( 'Milestone funding status', 'roh-heritage' ),
		'settled'     => __( 'settled of', 'roh-heritage' ),
		'target'      => __( 'target', 'roh-heritage' ),
		'pending'     => __( 'pending settlement — not yet available', 'roh-heritage' ),
		'next'        => __( 'Next milestone', 'roh-heritage' ),
		'sourcing'    => __( 'Sourcing plan', 'roh-heritage' ),
		'risk'        => __( 'Safety & travel', 'roh-heritage' ),
		'travelNo'    => __( 'Travel not authorized — requires owner approval.', 'roh-heritage' ),
		'travelYes'   => __( 'Travel authorized by the owner.', 'roh-heritage' ),
		'shop'        => __( 'Shop collection', 'roh-heritage' ),
		'view'        => __( 'View expedition', 'roh-heritage' ),
		'close'       => __( 'Close details', 'roh-heritage' ),
		'demo'        => __( 'DEMO DATA — not real transactions', 'roh-heritage' ),
		'docYes'      => __( 'Documentary available', 'roh-heritage' ),
		'docNo'       => __( 'Documentary not yet filmed', 'roh-heritage' ),
		/* translators: %d: number of expeditions */
		'count'       => __( '%d expeditions shown', 'roh-heritage' ),
		'none'        => __( 'No expeditions match these filters.', 'roh-heritage' ),
		'noMap'       => __( 'The interactive map could not start in this browser (WebGL unavailable). Every expedition is listed below.', 'roh-heritage' ),
		'pin'         => __( 'Open details for', 'roh-heritage' ),
		'mapLabel'    => __( 'World map of expedition destinations', 'roh-heritage' ),
	),
);
$roh_level   = in_array( $attributes['headingLevel'] ?? 'h2', array( 'h1', 'h2' ), true ) ? $attributes['headingLevel'] : 'h2';
$roh_heading = '' !== ( $attributes['heading'] ?? '' ) ? (string) $attributes['heading'] : __( 'The world is our archive', 'roh-heritage' );
$roh_filters = array(
	'country'     => array( __( 'Country', 'roh-heritage' ), $roh_opts( 'country' ) ),
	'continent'   => array( __( 'Continent', 'roh-heritage' ), $roh_opts( 'continent' ) ),
	'craft'       => array( __( 'Craft category', 'roh-heritage' ), $roh_opts( 'craft' ) ),
	'status'      => array( __( 'Status', 'roh-heritage' ), $roh_opts( 'status' ) ),
);
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-map alignfull', 'aria-labelledby' => $roh_uid . '-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> data-roh-map="<?php echo esc_attr( $roh_uid ); ?>">
	<div class="roh-inner">
		<?php echo roh_theme_section_head( __( 'World expedition map', 'roh-heritage' ), $roh_heading, $roh_level, $roh_uid . '-title' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<p class="roh-map__intro"><?php esc_html_e( 'Pins mark proposed destinations. Locations stay provisional until cultural research and safety review are complete.', 'roh-heritage' ); ?></p>

		<form class="roh-map__filters" data-roh-map-filters hidden aria-label="<?php esc_attr_e( 'Filter expeditions', 'roh-heritage' ); ?>">
			<?php foreach ( $roh_filters as $roh_key => $roh_def ) : ?>
				<label class="roh-field">
					<span class="roh-field__label"><?php echo esc_html( $roh_def[0] ); ?></span>
					<select name="<?php echo esc_attr( $roh_key ); ?>">
						<option value=""><?php esc_html_e( 'All', 'roh-heritage' ); ?></option>
						<?php foreach ( $roh_def[1] as $roh_v ) : ?>
							<option value="<?php echo esc_attr( $roh_v ); ?>"><?php echo esc_html( 'status' === $roh_key ? roh_theme_status_label( $roh_v ) : $roh_v ); ?></option>
						<?php endforeach; ?>
					</select>
				</label>
			<?php endforeach; ?>
			<label class="roh-field">
				<span class="roh-field__label"><?php esc_html_e( 'Funding progress', 'roh-heritage' ); ?></span>
				<select name="band">
					<option value=""><?php esc_html_e( 'All', 'roh-heritage' ); ?></option>
					<option value="0-25">0–25%</option>
					<option value="25-50">25–50%</option>
					<option value="50-75">50–75%</option>
					<option value="75-100">75–100%</option>
				</select>
			</label>
			<label class="roh-field">
				<span class="roh-field__label"><?php esc_html_e( 'Documentary', 'roh-heritage' ); ?></span>
				<select name="documentary">
					<option value=""><?php esc_html_e( 'All', 'roh-heritage' ); ?></option>
					<option value="yes"><?php esc_html_e( 'Available', 'roh-heritage' ); ?></option>
					<option value="no"><?php esc_html_e( 'Not yet filmed', 'roh-heritage' ); ?></option>
				</select>
			</label>
			<button type="reset" class="roh-btn roh-btn--ghost roh-btn--small"><?php esc_html_e( 'Reset filters', 'roh-heritage' ); ?></button>
		</form>
		<p class="roh-map__count" data-roh-map-count aria-live="polite"></p>
	</div>

	<div class="roh-map__layout">
		<div class="roh-map__canvas" data-roh-map-canvas></div>
		<aside class="roh-map__panel" data-roh-map-panel hidden tabindex="-1" aria-label="<?php esc_attr_e( 'Expedition details', 'roh-heritage' ); ?>"></aside>
	</div>

	<div class="roh-inner">
		<ol class="roh-map__list" data-roh-map-list>
			<?php foreach ( $roh_rows as $roh_r ) : ?>
				<li class="roh-map__item" data-id="<?php echo esc_attr( $roh_r['id'] ); ?>">
					<span class="roh-map__item-no"><?php echo esc_html( $roh_r['number'] ); ?></span>
					<span class="roh-map__item-main">
						<a class="roh-map__item-title" href="<?php echo esc_url( $roh_r['url'] ); ?>"><?php echo esc_html( $roh_r['title'] ); ?></a>
						<span class="roh-map__item-meta"><?php echo esc_html( $roh_r['country'] . ' · ' . $roh_r['craft'] . ' · ' . $roh_r['statusLabel'] ); ?></span>
					</span>
					<button type="button" class="roh-btn roh-btn--ghost roh-btn--small" data-roh-map-open="<?php echo esc_attr( $roh_r['id'] ); ?>" hidden>
						<?php esc_html_e( 'Details', 'roh-heritage' ); ?><span class="screen-reader-text"> — <?php echo esc_html( $roh_r['title'] ); ?></span>
					</button>
				</li>
			<?php endforeach; ?>
		</ol>
		<?php echo roh_theme_demo_label( $roh_demo ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<p class="roh-map__attr"><?php esc_html_e( 'Base map: Natural Earth (public domain), rendered offline with MapLibre GL JS. No third-party map tiles are loaded.', 'roh-heritage' ); ?></p>
	</div>
	<script type="application/json" data-roh-map-data><?php echo wp_json_encode( $roh_payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE ); ?></script>
</section>
