<?php
/**
 * HQ levels — gamified, computed ONLY from verified facts. Engine figures are ignored while
 * roh_is_demo_mode() is true (demo ledger data is not a verified fact). Levels are sequential.
 * Every fact can be overridden/extended via the `roh_hq_level_facts` filter.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * Collect verified facts.
 */
function roh_hq_level_facts(): array {
	$demo  = function_exists( 'roh_is_demo_mode' ) && roh_is_demo_mode();
	$facts = array(
		'engine_active'                   => function_exists( 'roh_get_expeditions' ),
		'demo_mode'                       => $demo,
		'milestone_started'               => false,
		'production_approved'             => false,
		'expedition_completed'            => false,
		'documentaries_completed'         => 0,
		'verified_artisan_partnerships'   => 0,
	);

	if ( $facts['engine_active'] && ! $demo ) {
		$exps = (array) roh_get_expeditions();
		foreach ( $exps as $exp ) {
			if ( 'completed' === ( $exp['status'] ?? '' ) ) {
				$facts['expedition_completed'] = true;
			}
			if ( function_exists( 'roh_get_milestones' ) ) {
				foreach ( (array) roh_get_milestones( (string) $exp['id'] ) as $m ) {
					if ( in_array( $m['status'] ?? '', array( 'approved', 'in_progress', 'completed' ), true ) ) {
						$facts['milestone_started'] = true;
					}
				}
			}
		}
	}

	// Documentaries: released episodes (engine episodes, else roh_episode meta).
	if ( function_exists( 'roh_get_episodes' ) ) {
		foreach ( (array) roh_get_episodes() as $ep ) {
			if ( 'released' === ( $ep['production_status'] ?? '' ) && ! empty( $ep['post_id'] ) ) {
				++$facts['documentaries_completed'];
			}
		}
	} elseif ( post_type_exists( 'roh_episode' ) ) {
		$facts['documentaries_completed'] = count(
			get_posts(
				array(
					'post_type'   => 'roh_episode',
					'post_status' => 'publish',
					'meta_key'    => '_roh_production_status', // phpcs:ignore WordPress.DB.SlowDBQuery
					'meta_value'  => 'released', // phpcs:ignore WordPress.DB.SlowDBQuery
					'numberposts' => -1,
					'fields'      => 'ids',
				)
			)
		);
	}

	// Verified artisan partnerships (owner-maintained CPT meta; not ledger data).
	if ( post_type_exists( 'roh_artisan' ) ) {
		$facts['verified_artisan_partnerships'] = count(
			get_posts(
				array(
					'post_type'   => 'roh_artisan',
					'post_status' => 'publish',
					'meta_key'    => '_roh_partnership_status', // phpcs:ignore WordPress.DB.SlowDBQuery
					'meta_value'  => 'verified', // phpcs:ignore WordPress.DB.SlowDBQuery
					'numberposts' => -1,
					'fields'      => 'ids',
				)
			)
		);
	}

	// Production approval: approved milestone_transition for the production milestone,
	// or an approved approval whose payload marks documentary pre-production.
	foreach ( roh_hq_get_approvals( array( 'status' => 'approved', 'limit' => 500 ) ) as $a ) {
		$p = $a['payload'];
		if ( ( 'milestone_transition' === $a['type'] && 'production' === ( $p['milestone_key'] ?? '' ) )
			|| 'documentary_preproduction' === ( $p['subject'] ?? '' ) ) {
			$facts['production_approved'] = true;
			break;
		}
	}

	return apply_filters( 'roh_hq_level_facts', $facts );
}

/**
 * Level definitions with unlock checks.
 */
function roh_hq_level_definitions(): array {
	return array(
		array( 'level' => 1, 'name' => 'THE ARCHIVE', 'criteria' => 'Default — the HQ opens with research.', 'check' => static fn( $f ) => true ),
		array( 'level' => 2, 'name' => 'THE WORKSHOP', 'criteria' => 'First expedition milestone reaches approved, in progress or completed (real funds, not demo data).', 'check' => static fn( $f ) => ! empty( $f['milestone_started'] ) ),
		array( 'level' => 3, 'name' => 'THE PRODUCTION HOUSE', 'criteria' => 'Owner approves the production milestone transition or documentary pre-production.', 'check' => static fn( $f ) => ! empty( $f['production_approved'] ) ),
		array( 'level' => 4, 'name' => 'THE GLOBAL FIELD OFFICE', 'criteria' => 'First expedition marked completed.', 'check' => static fn( $f ) => ! empty( $f['expedition_completed'] ) ),
		array( 'level' => 5, 'name' => 'THE MUSEUM OF HUMANITY', 'criteria' => '5 released documentaries and at least 1 verified artisan partnership.', 'check' => static fn( $f ) => (int) $f['documentaries_completed'] >= 5 && (int) $f['verified_artisan_partnerships'] >= 1 ),
	);
}

/**
 * Current level + all levels with locked/unlocked state.
 */
function roh_hq_levels(): array {
	$facts   = roh_hq_level_facts();
	$current = 1;
	$levels  = array();
	$chain   = true;
	foreach ( roh_hq_level_definitions() as $def ) {
		$met   = (bool) call_user_func( $def['check'], $facts );
		$chain = $chain && $met;
		if ( $chain ) {
			$current = $def['level'];
		}
		$levels[] = array(
			'level'    => $def['level'],
			'name'     => $def['name'],
			'criteria' => $def['criteria'],
			'unlocked' => $chain,
		);
	}
	return array(
		'current' => $current,
		'name'    => $levels[ $current - 1 ]['name'],
		'levels'  => $levels,
		'facts'   => $facts,
		'note'    => $facts['demo_mode'] ? 'Engine is in demo mode — DEMO DATA — not real transactions — is not counted toward HQ levels.' : '',
	);
}
