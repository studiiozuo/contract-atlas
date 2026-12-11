<?php
/**
 * Fixture fallback used when the roh-expedition-engine plugin is not active.
 *
 * Resolution order for seed data:
 *   1. ROH_SEED_DIR constant (absolute path to data/seed) if defined and readable.
 *   2. The platform repository layout (roh-platform/data/seed) relative to this theme.
 *   3. inc/fixtures-data.php — a generated snapshot bundled with the theme.
 *
 * Everything returned from here is DEMO data: no figure in this file is a real
 * transaction. Funding figures are always zero — the theme never invents money,
 * supporters or progress.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

/**
 * Directory holding seed JSON, or '' if none is readable.
 */
function roh_theme_seed_dir(): string {
	$candidates = array();
	if ( defined( 'ROH_SEED_DIR' ) && is_string( ROH_SEED_DIR ) ) {
		$candidates[] = ROH_SEED_DIR;
	}
	// theme/inc -> theme -> themes -> wordpress -> roh-platform.
	$candidates[] = dirname( __DIR__, 4 ) . '/data/seed';
	$candidates[] = get_theme_file_path( '../../../data/seed' );

	foreach ( $candidates as $dir ) {
		$dir = rtrim( (string) $dir, '/\\' );
		if ( '' !== $dir && is_readable( $dir . '/expeditions.json' ) ) {
			return $dir;
		}
	}
	return '';
}

/**
 * Load one seed document (expeditions|products|episodes|relics).
 *
 * @param string $name Seed name.
 * @return array<string,mixed>
 */
function roh_theme_seed( string $name ): array {
	static $cache = array();
	if ( isset( $cache[ $name ] ) ) {
		return $cache[ $name ];
	}
	$data = null;
	$dir  = roh_theme_seed_dir();
	if ( '' !== $dir && is_readable( $dir . '/' . $name . '.json' ) ) {
		// Local file read; wp_remote_get is not applicable.
		$raw  = file_get_contents( $dir . '/' . $name . '.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$data = is_string( $raw ) ? json_decode( $raw, true ) : null;
	}
	if ( ! is_array( $data ) ) {
		static $bundled = null;
		if ( null === $bundled ) {
			$bundled = require __DIR__ . '/fixtures-data.php';
		}
		$data = is_array( $bundled[ $name ] ?? null ) ? $bundled[ $name ] : array();
	}
	$cache[ $name ] = $data;
	return $data;
}

/**
 * Normalise a seed expedition into the CONTRACT expedition array shape.
 *
 * @param array<string,mixed> $e Seed row.
 * @return array<string,mixed>
 */
function roh_theme_fixture_normalise_expedition( array $e ): array {
	$seed     = roh_theme_seed( 'expeditions' );
	$episodes = roh_theme_seed( 'episodes' )['episodes'] ?? array();
	$episode  = null;
	foreach ( $episodes as $ep ) {
		if ( ( $ep['expedition_id'] ?? '' ) === ( $e['id'] ?? '' ) ) {
			$episode = $ep;
			break;
		}
	}
	return array(
		'id'                     => (string) ( $e['id'] ?? '' ),
		'post_id'                => 0,
		'slug'                   => (string) ( $e['slug'] ?? '' ),
		'number'                 => (string) ( $e['id'] ?? '' ),
		'title'                  => (string) ( $e['title'] ?? '' ),
		'original_apparel_title' => $e['original_apparel_title'] ?? null,
		'country'                => (string) ( $e['country'] ?? '' ),
		'continent'              => (string) ( $e['continent'] ?? '' ),
		'region_label'           => (string) ( $e['region_label'] ?? '' ),
		'lat'                    => (float) ( $e['lat'] ?? 0 ),
		'lng'                    => (float) ( $e['lng'] ?? 0 ),
		'location_status'        => 'provisional',
		'craft_category'         => (string) ( $e['craft_category'] ?? '' ),
		'status'                 => (string) ( $e['status'] ?? 'research' ),
		'palette'                => array_values( (array) ( $e['palette'] ?? array() ) ),
		'documentary_premise'    => (string) ( $e['documentary_premise'] ?? '' ),
		'heritage_overview'      => (string) ( $e['heritage_overview'] ?? '' ),
		'potential_products'     => array_values( (array) ( $e['potential_products'] ?? array() ) ),
		'sourcing_plan'          => (string) ( $e['sourcing_plan'] ?? '' ),
		'risk_level'             => (string) ( $e['risk_level'] ?? 'standard' ),
		'risk_notes'             => (string) ( $e['risk_notes'] ?? '' ),
		'travel_authorized'      => false,
		'documentary_available'  => false,
		'episode_id'             => $episode ? (string) $episode['slug'] : null,
		'collection_slug'        => (string) ( $e['slug'] ?? '' ),
		'allocation_pct'         => (int) ( $seed['default_allocation_bp'] ?? 7000 ),
		'budget_target'          => (int) ( $e['budget_target'] ?? 0 ),
		'currency'               => (string) ( $seed['currency'] ?? 'USD' ),
		'url'                    => home_url( '/expeditions/' . rawurlencode( (string) ( $e['slug'] ?? '' ) ) . '/' ),
	);
}

/**
 * Fixture expeditions.
 *
 * @param array<string,mixed> $args Supports 'status'.
 * @return array<int,array<string,mixed>>
 */
function roh_theme_fixture_expeditions( array $args = array() ): array {
	$rows = array_map( 'roh_theme_fixture_normalise_expedition', roh_theme_seed( 'expeditions' )['expeditions'] ?? array() );
	if ( ! empty( $args['status'] ) ) {
		$want = (array) $args['status'];
		$rows = array_values( array_filter( $rows, static fn( $r ) => in_array( $r['status'], $want, true ) ) );
	}
	return $rows;
}

/**
 * Fixture milestones: template thresholds, all LOCKED (no real funding exists).
 *
 * @param string $expedition_id Expedition id.
 * @return array<int,array<string,mixed>>
 */
function roh_theme_fixture_milestones( string $expedition_id ): array {
	$out = array();
	foreach ( roh_theme_seed( 'expeditions' )['milestone_template'] ?? array() as $m ) {
		$out[] = array(
			'expedition_id' => $expedition_id,
			'key'           => (string) $m['key'],
			'label'         => (string) $m['label'],
			'threshold'     => (int) $m['threshold'],
			'unlocks'       => (string) ( $m['unlocks'] ?? '' ),
			'status'        => 'locked',
		);
	}
	return $out;
}

/**
 * Fixture funding summary: every figure zero. Honest, never invented.
 *
 * @param string $expedition_id Expedition id.
 * @return array<string,mixed>
 */
function roh_theme_fixture_funding( string $expedition_id ): array {
	$exp       = null;
	foreach ( roh_theme_fixture_expeditions() as $e ) {
		if ( $e['id'] === $expedition_id ) {
			$exp = $e;
		}
	}
	$milestones = roh_theme_fixture_milestones( $expedition_id );
	$next       = $milestones[0] ?? null;
	return array(
		'expedition_id'           => $expedition_id,
		'currency'                => $exp['currency'] ?? 'USD',
		'gross_merchandise_sales' => 0,
		'net_contribution'        => 0,
		'allocated_total'         => 0,
		'allocated_settled'       => 0,
		'allocated_pending'       => 0,
		'committed_costs'         => 0,
		'spent_costs'             => 0,
		'available_cash'          => 0,
		'budget_target'           => (int) ( $exp['budget_target'] ?? 0 ),
		'progress_pct'            => 0,
		'supporters_verified'     => 0,
		'next_milestone'          => $next ? array(
			'key'       => $next['key'],
			'label'     => $next['label'],
			'threshold' => $next['threshold'],
			'remaining' => $next['threshold'],
		) : null,
		'is_demo'                 => true,
	);
}

/**
 * Fixture platform stats: counts derived from seed statuses, money zero.
 *
 * @return array<string,mixed>
 */
function roh_theme_fixture_platform_stats(): array {
	$exps = roh_theme_fixture_expeditions();
	return array(
		'active_expeditions'              => count( array_filter( $exps, static fn( $e ) => 'active' === $e['status'] ) ),
		'completed_expeditions'           => count( array_filter( $exps, static fn( $e ) => 'completed' === $e['status'] ) ),
		'merchandise_revenue'             => 0,
		'expedition_funds_allocated'      => 0,
		'verified_supporters'             => 0,
		'documentary_milestones_achieved' => 0,
		'confirmed_artisan_partnerships'  => 0,
		'currency'                        => roh_theme_seed( 'expeditions' )['currency'] ?? 'USD',
		'is_demo'                         => true,
		'as_of'                           => gmdate( 'c' ),
	);
}
