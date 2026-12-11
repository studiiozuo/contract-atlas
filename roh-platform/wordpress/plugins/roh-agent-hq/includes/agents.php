<?php
/**
 * Agent registry (data/agents.json, mirrored by agents/*.md).
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * All agents keyed by agent key.
 *
 * @return array<string, array>
 */
function roh_hq_agents(): array {
	static $agents = null;
	if ( null === $agents ) {
		$agents = array();
		$raw    = file_get_contents( ROH_HQ_DIR . 'data/agents.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$data   = $raw ? json_decode( $raw, true ) : array();
		foreach ( (array) ( $data['agents'] ?? array() ) as $agent ) {
			$agents[ $agent['key'] ] = $agent;
		}
		$agents = apply_filters( 'roh_hq_agents', $agents );
	}
	return $agents;
}

/**
 * One agent or null.
 */
function roh_hq_agent( string $key ): ?array {
	$agents = roh_hq_agents();
	return $agents[ $key ] ?? null;
}
