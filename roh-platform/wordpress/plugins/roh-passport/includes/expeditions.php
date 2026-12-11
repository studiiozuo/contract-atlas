<?php
/**
 * Expedition lookup for the passport (engine first, bundled seed fallback).
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

/**
 * Fallback copy of the founding expedition coordinates (data/seed/expeditions.json).
 * Used only when roh-expedition-engine is not active. Locations are provisional.
 *
 * @return array<string, array>
 */
function roh_passport_seed_expeditions(): array {
	return array(
		'001' => array( 'id' => '001', 'title' => 'CLAY & FIRE', 'country' => 'China', 'region_label' => 'Jingdezhen, Jiangxi (proposed)', 'lat' => 29.2689, 'lng' => 117.1784, 'status' => 'active', 'documentary_available' => false, 'location_status' => 'provisional' ),
		'002' => array( 'id' => '002', 'title' => 'MENDED HISTORY', 'country' => 'Japan', 'region_label' => 'Aomori Prefecture (proposed, pending research)', 'lat' => 40.8244, 'lng' => 140.7400, 'status' => 'active', 'documentary_available' => false, 'location_status' => 'provisional' ),
		'003' => array( 'id' => '003', 'title' => 'HAND-PULLED HERITAGE', 'country' => 'China', 'region_label' => 'Lanzhou, Gansu (proposed)', 'lat' => 36.0611, 'lng' => 103.8343, 'status' => 'active', 'documentary_available' => false, 'location_status' => 'provisional' ),
		'004' => array( 'id' => '004', 'title' => 'WOVEN MEMORY', 'country' => 'Afghanistan', 'region_label' => 'Afghanistan — remote and diaspora production only', 'lat' => 34.5553, 'lng' => 69.2075, 'status' => 'upcoming', 'documentary_available' => false, 'location_status' => 'provisional' ),
	);
}

/**
 * All expeditions keyed by id.
 *
 * @return array<string, array>
 */
function roh_passport_expeditions(): array {
	static $cache = null;
	if ( null !== $cache ) {
		return $cache;
	}
	$list = array();
	if ( function_exists( 'roh_get_expeditions' ) ) {
		$engine = roh_get_expeditions();
		if ( is_array( $engine ) ) {
			foreach ( $engine as $exp ) {
				if ( is_array( $exp ) && ! empty( $exp['id'] ) ) {
					$list[ (string) $exp['id'] ] = $exp;
				}
			}
		}
	}
	if ( empty( $list ) ) {
		$list = roh_passport_seed_expeditions();
	}
	$cache = apply_filters( 'roh_passport_expeditions', $list );
	return $cache;
}

/**
 * One expedition or null.
 */
function roh_passport_expedition( string $expedition_id ): ?array {
	$all = roh_passport_expeditions();
	return $all[ $expedition_id ] ?? null;
}

/**
 * Stamp label for an expedition. 001–004 fixed; others "{TITLE} KEEPER" (filterable).
 */
function roh_passport_stamp_name( string $expedition_id ): string {
	$fixed = array(
		'001' => 'PORCELAIN KEEPER',
		'002' => 'THREAD KEEPER',
		'003' => 'HERITAGE CHEF',
		'004' => 'MEMORY WEAVER',
	);
	if ( isset( $fixed[ $expedition_id ] ) ) {
		$name = $fixed[ $expedition_id ];
	} else {
		$exp   = roh_passport_expedition( $expedition_id );
		$title = $exp['title'] ?? ( 'EXPEDITION ' . $expedition_id );
		$name  = strtoupper( $title ) . ' KEEPER';
	}
	return (string) apply_filters( 'roh_passport_stamp_name', $name, $expedition_id );
}

/**
 * Stable machine key for a stamp.
 */
function roh_passport_stamp_key( string $expedition_id ): string {
	return sanitize_key( 'stamp-' . $expedition_id . '-' . sanitize_title( roh_passport_stamp_name( $expedition_id ) ) );
}
