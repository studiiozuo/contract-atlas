<?php
/**
 * Stamps, levels and badges.
 *
 * Stamps are awarded per expedition when the engine reports a settled order and
 * revoked when it reports a full reversal. Everything here is idempotent.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

add_action( 'roh_order_settled', 'roh_passport_on_order_settled', 10, 4 );
add_action( 'roh_order_fully_reversed', 'roh_passport_on_order_reversed', 10, 3 );
add_action( 'user_register', 'roh_passport_claim_guest_stamps_for_user', 20, 1 );
add_action( 'wp_login', 'roh_passport_claim_guest_stamps_on_login', 20, 2 );

/**
 * Hash an e-mail the same way the engine does (engine function preferred).
 *
 * Uses the engine's roh_customer_ref() so guest stamps can be matched to accounts later;
 * falls back to a keyed HMAC so the raw address is never stored in the stamps table.
 */
function roh_passport_email_hash( string $email ): string {
	$email = strtolower( trim( $email ) );
	if ( '' === $email ) {
		return '';
	}
	if ( function_exists( 'roh_customer_ref' ) ) {
		$hash = (string) roh_customer_ref( $email ); // Engine's HMAC customer ref (4th arg of roh_order_settled).
	} else {
		$hash = hash_hmac( 'sha256', $email, wp_salt( 'auth' ) );
	}
	return (string) apply_filters( 'roh_passport_email_hash', $hash, $email );
}

/**
 * Engine hook: roh_order_settled.
 *
 * @param int    $order_id       Order id.
 * @param array  $expedition_ids Expedition ids in the order.
 * @param int    $customer_id    WP user id (0 for guests).
 * @param string $email_hash     Customer e-mail hash.
 */
function roh_passport_on_order_settled( $order_id, $expedition_ids, $customer_id = 0, $email_hash = '' ): void {
	foreach ( array_unique( array_map( 'strval', (array) $expedition_ids ) ) as $expedition_id ) {
		roh_passport_award_stamp( (int) $customer_id, (string) $email_hash, $expedition_id, (int) $order_id );
	}
}

/**
 * Engine hook: roh_order_fully_reversed.
 */
function roh_passport_on_order_reversed( $order_id, $expedition_ids = array(), $customer_id = 0 ): void {
	roh_passport_revoke_order_stamps( (int) $order_id );
}

/**
 * Award one stamp. Returns the stamp id (existing or new) or 0 on invalid input.
 * Idempotent on (user_id, expedition_id, source_order_id). A stamp revoked by a
 * full reversal stays revoked (reversal is final for that order).
 */
function roh_passport_award_stamp( int $user_id, string $email_hash, string $expedition_id, int $order_id ): int {
	global $wpdb;
	$expedition_id = preg_replace( '/[^0-9A-Za-z_-]/', '', $expedition_id );
	if ( '' === $expedition_id || $order_id <= 0 || ( $user_id <= 0 && '' === $email_hash ) ) {
		return 0;
	}
	$table    = roh_passport_table();
	$existing = $wpdb->get_var(
		$wpdb->prepare(
			"SELECT id FROM {$table} WHERE user_id = %d AND expedition_id = %s AND source_order_id = %d",
			$user_id,
			$expedition_id,
			$order_id
		)
	);
	if ( $existing ) {
		return (int) $existing;
	}
	$suppress = $wpdb->suppress_errors( true ); // Unique key guards concurrent duplicates.
	$ok       = $wpdb->insert(
		$table,
		array(
			'user_id'         => $user_id,
			'email_hash'      => substr( sanitize_text_field( $email_hash ), 0, 128 ),
			'expedition_id'   => $expedition_id,
			'stamp_key'       => roh_passport_stamp_key( $expedition_id ),
			'source_order_id' => $order_id,
			'status'          => 'active',
			'awarded_at'      => current_time( 'mysql', true ),
		),
		array( '%d', '%s', '%s', '%s', '%d', '%s', '%s' )
	);
	$wpdb->suppress_errors( $suppress );
	if ( ! $ok ) {
		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE user_id = %d AND expedition_id = %s AND source_order_id = %d",
				$user_id,
				$expedition_id,
				$order_id
			)
		);
	}
	$id = (int) $wpdb->insert_id;
	do_action( 'roh_passport_stamp_awarded', $id, $user_id, $expedition_id, $order_id );
	return $id;
}

/**
 * Revoke all active stamps from an order. Returns number revoked.
 */
function roh_passport_revoke_order_stamps( int $order_id ): int {
	global $wpdb;
	if ( $order_id <= 0 ) {
		return 0;
	}
	$table = roh_passport_table();
	$n     = $wpdb->query(
		$wpdb->prepare(
			"UPDATE {$table} SET status = 'revoked', revoked_at = %s WHERE source_order_id = %d AND status = 'active'",
			current_time( 'mysql', true ),
			$order_id
		)
	);
	if ( $n ) {
		do_action( 'roh_passport_stamps_revoked', $order_id, (int) $n );
	}
	return (int) $n;
}

/**
 * Attach guest stamps (user_id 0) that match the user's e-mail hash.
 */
function roh_passport_claim_guest_stamps_for_user( $user_id ): int {
	global $wpdb;
	$user = get_userdata( (int) $user_id );
	if ( ! $user || ! $user->user_email ) {
		return 0;
	}
	$hash  = roh_passport_email_hash( $user->user_email );
	$table = roh_passport_table();
	$rows  = $wpdb->get_results(
		$wpdb->prepare( "SELECT id, expedition_id, source_order_id FROM {$table} WHERE user_id = 0 AND email_hash = %s", $hash )
	);
	$claimed = 0;
	foreach ( (array) $rows as $row ) {
		$dupe = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE user_id = %d AND expedition_id = %s AND source_order_id = %d",
				(int) $user_id,
				$row->expedition_id,
				(int) $row->source_order_id
			)
		);
		if ( $dupe ) {
			continue;
		}
		$claimed += (int) $wpdb->update( $table, array( 'user_id' => (int) $user_id ), array( 'id' => (int) $row->id ), array( '%d' ), array( '%d' ) );
	}
	return $claimed;
}

/**
 * Login wrapper.
 */
function roh_passport_claim_guest_stamps_on_login( $login, $user ): void {
	if ( $user instanceof WP_User ) {
		roh_passport_claim_guest_stamps_for_user( $user->ID );
	}
}

/**
 * Stamps for a user.
 *
 * @param int  $user_id     User.
 * @param bool $active_only Only active stamps.
 * @return array<int, array>
 */
function roh_passport_get_stamps( int $user_id, bool $active_only = true ): array {
	global $wpdb;
	if ( $user_id <= 0 ) {
		return array();
	}
	$table = roh_passport_table();
	$sql   = "SELECT id, expedition_id, stamp_key, source_order_id, status, awarded_at, revoked_at FROM {$table} WHERE user_id = %d";
	if ( $active_only ) {
		$sql .= " AND status = 'active'";
	}
	$sql .= ' ORDER BY awarded_at ASC, id ASC';
	$rows = $wpdb->get_results( $wpdb->prepare( $sql, $user_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	return is_array( $rows ) ? $rows : array();
}

/**
 * Distinct expedition (collection) ids with an active stamp.
 *
 * @return string[]
 */
function roh_passport_collected_expeditions( int $user_id ): array {
	global $wpdb;
	if ( $user_id <= 0 ) {
		return array();
	}
	$table = roh_passport_table();
	$ids   = $wpdb->get_col(
		$wpdb->prepare( "SELECT DISTINCT expedition_id FROM {$table} WHERE user_id = %d AND status = 'active' ORDER BY expedition_id ASC", $user_id )
	);
	return array_map( 'strval', (array) $ids );
}

/**
 * Level definitions (threshold = distinct collections with active stamps).
 */
function roh_passport_level_definitions(): array {
	return apply_filters(
		'roh_passport_levels',
		array(
			array( 'key' => 'archivist', 'label' => 'ARCHIVIST', 'min' => 10 ),
			array( 'key' => 'heritage-keeper', 'label' => 'HERITAGE KEEPER', 'min' => 5 ),
			array( 'key' => 'collector', 'label' => 'COLLECTOR', 'min' => 3 ),
			array( 'key' => 'explorer', 'label' => 'EXPLORER', 'min' => 1 ),
		)
	);
}

/**
 * Level for a count of distinct collections.
 *
 * @return array{key:string,label:string,min:int,collections:int,next:?array}
 */
function roh_passport_level_for_count( int $collections ): array {
	$defs = roh_passport_level_definitions();
	usort( $defs, static fn( $a, $b ) => $b['min'] <=> $a['min'] );
	$level = array( 'key' => 'passport-holder', 'label' => 'PASSPORT HOLDER', 'min' => 0 );
	foreach ( $defs as $def ) {
		if ( $collections >= (int) $def['min'] ) {
			$level = $def;
			break;
		}
	}
	$next = null;
	foreach ( array_reverse( $defs ) as $def ) {
		if ( (int) $def['min'] > $collections ) {
			$next = array(
				'key'       => $def['key'],
				'label'     => $def['label'],
				'min'       => (int) $def['min'],
				'remaining' => (int) $def['min'] - $collections,
			);
			break;
		}
	}
	$level['min']         = (int) $level['min'];
	$level['collections'] = $collections;
	$level['next']        = $next;
	return $level;
}

/**
 * Level for a user.
 */
function roh_passport_user_level( int $user_id ): array {
	return roh_passport_level_for_count( count( roh_passport_collected_expeditions( $user_id ) ) );
}

/**
 * Product types a complete collection has (5 types per collection).
 */
function roh_passport_collection_product_types( string $expedition_id ): array {
	return array_values( (array) apply_filters( 'roh_passport_collection_product_types', array( 'TEE', 'HOOD', 'PANT', 'SET', 'FULL' ), $expedition_id ) );
}

/**
 * Badges earned by a user.
 *
 * - collection-complete-{id}: bought all product types of a collection. Data is supplied via
 *   filter `roh_passport_purchased_product_types` ( array $types, int $user_id, string $expedition_id )
 *   because WooCommerce order data is not read directly by this plugin.
 * - documentary-supporter: active stamp on an expedition whose documentary is available
 *   (filter `roh_passport_is_documentary_supporter` can override).
 *
 * @return array<int, array{key:string,label:string,description:string}>
 */
function roh_passport_user_badges( int $user_id ): array {
	$badges    = array();
	$collected = roh_passport_collected_expeditions( $user_id );
	foreach ( $collected as $exp_id ) {
		$required  = roh_passport_collection_product_types( $exp_id );
		$purchased = array_map( 'strtoupper', (array) apply_filters( 'roh_passport_purchased_product_types', array(), $user_id, $exp_id ) );
		if ( $required && ! array_diff( array_map( 'strtoupper', $required ), $purchased ) ) {
			$exp      = roh_passport_expedition( $exp_id );
			$badges[] = array(
				'key'         => 'collection-complete-' . $exp_id,
				'label'       => 'COLLECTION COMPLETE — ' . strtoupper( $exp['title'] ?? $exp_id ),
				'description' => 'Collected every product type in this expedition collection.',
			);
		}
	}
	$supporter = false;
	foreach ( $collected as $exp_id ) {
		$exp = roh_passport_expedition( $exp_id );
		if ( ! empty( $exp['documentary_available'] ) ) {
			$supporter = true;
			break;
		}
	}
	if ( apply_filters( 'roh_passport_is_documentary_supporter', $supporter, $user_id, $collected ) ) {
		$badges[] = array(
			'key'         => 'documentary-supporter',
			'label'       => 'DOCUMENTARY SUPPORTER',
			'description' => 'Supported an expedition whose documentary has been released.',
		);
	}
	return apply_filters( 'roh_passport_badges', $badges, $user_id );
}
