<?php
/**
 * Read models for the dashboard and REST. Only real data — every section returns an explicit
 * empty / not-connected state rather than invented numbers.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * Agent roster with live state from the task/run/approval tables.
 */
function roh_hq_agent_roster(): array {
	global $wpdb;
	$tasks_t = roh_hq_table( 'tasks' );
	$runs_t  = roh_hq_table( 'runs' );
	$appr_t  = roh_hq_table( 'approvals' );
	$since30 = roh_hq_now( -30 * DAY_IN_SECONDS );
	$since7  = roh_hq_now( -7 * DAY_IN_SECONDS );

	$status_counts = array();
	foreach ( (array) $wpdb->get_results( "SELECT agent_key, status, COUNT(*) AS n, MAX(updated_at) AS last FROM {$tasks_t} GROUP BY agent_key, status", ARRAY_A ) as $r ) { // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$status_counts[ $r['agent_key'] ][ $r['status'] ] = array( (int) $r['n'], (string) $r['last'] );
	}
	$run_stats = array();
	foreach ( (array) $wpdb->get_results( $wpdb->prepare( "SELECT agent_key, status, COUNT(*) AS n, SUM(cost_minor) AS cost, SUM(tokens) AS tokens, MAX(COALESCE(finished_at, started_at)) AS last FROM {$runs_t} WHERE started_at >= %s GROUP BY agent_key, status", $since30 ), ARRAY_A ) as $r ) {
		$run_stats[ $r['agent_key'] ][ $r['status'] ] = $r;
	}
	$pending_by_agent = array();
	foreach ( (array) $wpdb->get_results( "SELECT requested_by_agent AS a, COUNT(*) AS n FROM {$appr_t} WHERE status = 'pending' GROUP BY requested_by_agent", ARRAY_A ) as $r ) { // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$pending_by_agent[ $r['a'] ] = (int) $r['n'];
	}

	$roster = array();
	foreach ( roh_hq_agents() as $key => $agent ) {
		$sc      = $status_counts[ $key ] ?? array();
		$rs      = $run_stats[ $key ] ?? array();
		$current = $wpdb->get_row( $wpdb->prepare( "SELECT id, title, type, status, claimed_by, claim_expires_at, updated_at FROM {$tasks_t} WHERE agent_key = %s AND status IN ('claimed','running') ORDER BY updated_at DESC LIMIT 1", $key ), ARRAY_A );
		$done    = (int) ( $rs['completed']['n'] ?? 0 );
		$failed  = (int) ( $rs['failed']['n'] ?? 0 );
		$last    = '';
		foreach ( $sc as $pair ) {
			$last = max( $last, $pair[1] );
		}
		foreach ( $rs as $r ) {
			$last = max( $last, (string) $r['last'] );
		}
		$blockers = (array) $wpdb->get_results(
			$wpdb->prepare( "SELECT id, title, status, error, updated_at FROM {$tasks_t} WHERE agent_key = %s AND (status = 'needs_approval' OR (status = 'failed' AND updated_at >= %s)) ORDER BY id DESC LIMIT 5", $key, $since7 ),
			ARRAY_A
		);
		$preview = $wpdb->get_row( $wpdb->prepare( "SELECT task_id, output_preview, finished_at, status FROM {$runs_t} WHERE agent_key = %s AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1", $key ), ARRAY_A );
		$cost    = 0;
		$tokens  = 0;
		foreach ( $rs as $r ) {
			$cost   += (int) $r['cost'];
			$tokens += (int) $r['tokens'];
		}
		$budget = array(
			'period'            => 'last 30 days',
			'run_cost_minor'    => $cost,
			'tokens'            => $tokens,
			'currency'          => 'USD',
		);
		if ( 'creative-studio' === $key ) {
			$b                          = get_option( 'roh_creative_credit_budget', '' );
			$budget['credits_used']     = roh_hq_creative_credits_used();
			$budget['credits_budget']   = is_numeric( $b ) ? (float) $b : null;
			$budget['higgsfield_balance'] = null;
			$budget['higgsfield_note']  = 'Higgsfield usage: credits balance must be read via Higgsfield MCP — not connected from WordPress.';
		}
		$state = $current ? 'working' : ( $blockers ? 'blocked' : 'idle' );
		$roster[] = array(
			'key'                 => $key,
			'number'              => $agent['number'],
			'name'                => $agent['name'],
			'role'                => $agent['role'],
			'responsibilities'    => $agent['responsibilities'],
			'hard_limits'         => $agent['hard_limits'],
			'approval_types'      => $agent['approval_types'],
			'state'               => $state,
			'current_task'        => $current ?: null,
			'queue_length'        => (int) ( $sc['queued'][0] ?? 0 ),
			'last_activity'       => '' !== $last ? $last : null,
			'completion_rate'     => ( $done + $failed ) > 0 ? round( $done / ( $done + $failed ), 3 ) : null,
			'runs_completed_30d'  => $done,
			'runs_failed_30d'     => $failed,
			'pending_approvals'   => (int) ( $pending_by_agent[ $key ] ?? 0 ),
			'budget_usage'        => $budget,
			'blockers'            => $blockers,
			'last_output_preview' => $preview ?: null,
			'internal_task_types' => array_values(
				array_map(
					static fn( $k ) => substr( $k, strlen( $key ) + 1 ),
					array_filter( array_keys( roh_hq_internal_executors() ), static fn( $k ) => 0 === strpos( $k, $key . '.' ) )
				)
			),
		);
	}
	return $roster;
}

/**
 * Expedition Radar: engine expeditions + funding + milestones.
 */
function roh_hq_radar_data(): array {
	if ( ! function_exists( 'roh_get_expeditions' ) ) {
		return array( 'connected' => false, 'message' => 'Expedition engine not active.' );
	}
	$out = array();
	foreach ( (array) roh_get_expeditions() as $exp ) {
		$id    = (string) $exp['id'];
		$out[] = array(
			'expedition' => $exp,
			'funding'    => function_exists( 'roh_get_funding_summary' ) ? roh_get_funding_summary( $id ) : null,
			'milestones' => function_exists( 'roh_get_milestones' ) ? roh_get_milestones( $id ) : array(),
		);
	}
	return array(
		'connected'   => true,
		'is_demo'     => function_exists( 'roh_is_demo_mode' ) && roh_is_demo_mode(),
		'expeditions' => $out,
	);
}

/**
 * Documentary pipeline columns.
 */
function roh_hq_pipeline_columns(): array {
	return array(
		'research'       => 'Research',
		'pre_production' => 'Pre-production',
		'funding'        => 'Funding',
		'scheduling'     => 'Scheduling',
		'filming'        => 'Filming',
		'editing'        => 'Editing',
		'review'         => 'Review',
		'released'       => 'Released',
	);
}

/**
 * Episodes grouped by production_status.
 */
function roh_hq_pipeline_data(): array {
	$cols = array_fill_keys( array_keys( roh_hq_pipeline_columns() ), array() );
	if ( ! function_exists( 'roh_get_episodes' ) ) {
		return array( 'connected' => false, 'columns' => $cols, 'message' => 'Episode data comes from the expedition engine, which is not active.' );
	}
	$other = array();
	foreach ( (array) roh_get_episodes() as $ep ) {
		$status = str_replace( '-', '_', sanitize_key( (string) ( $ep['production_status'] ?? 'research' ) ) );
		$card   = array(
			'title'         => (string) ( $ep['title'] ?? '' ),
			'expedition_id' => (string) ( $ep['expedition_id'] ?? '' ),
			'post_id'       => (int) ( $ep['post_id'] ?? 0 ),
		);
		if ( isset( $cols[ $status ] ) ) {
			$cols[ $status ][] = $card;
		} else {
			$other[] = $card + array( 'status' => $status );
		}
	}
	return array( 'connected' => true, 'columns' => $cols, 'other' => $other );
}

/**
 * Artisan CRM list.
 */
function roh_hq_artisans(): array {
	if ( ! post_type_exists( 'roh_artisan' ) ) {
		return array( 'available' => false, 'items' => array() );
	}
	$items = array();
	foreach ( get_posts( array( 'post_type' => 'roh_artisan', 'post_status' => array( 'publish', 'draft', 'pending', 'private' ), 'numberposts' => 200 ) ) as $p ) {
		$items[] = array(
			'id'          => $p->ID,
			'title'       => $p->post_title,
			'post_status' => $p->post_status,
			'partnership' => (string) get_post_meta( $p->ID, '_roh_partnership_status', true ),
			'expedition'  => (string) get_post_meta( $p->ID, '_roh_expedition_id', true ),
			'consent'     => (bool) get_post_meta( $p->ID, '_roh_consent_on_file', true ),
			'edit_link'   => get_edit_post_link( $p->ID, 'raw' ),
		);
	}
	return array( 'available' => true, 'items' => $items );
}

/**
 * Asset registry rows.
 */
function roh_hq_assets( int $limit = 100 ): array {
	global $wpdb;
	$t = roh_hq_table( 'assets' );
	return (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t} ORDER BY id DESC LIMIT %d", $limit ), ARRAY_A );
}
