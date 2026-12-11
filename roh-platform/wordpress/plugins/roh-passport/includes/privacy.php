<?php
/**
 * Personal data export / erase (Tools → Export / Erase Personal Data).
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

add_filter( 'wp_privacy_personal_data_exporters', 'roh_passport_register_exporter' );
add_filter( 'wp_privacy_personal_data_erasers', 'roh_passport_register_eraser' );
add_action( 'admin_init', 'roh_passport_privacy_policy_text' );

/**
 * Register exporter.
 */
function roh_passport_register_exporter( array $exporters ): array {
	$exporters['roh-passport'] = array(
		'exporter_friendly_name' => 'ROH Expedition Passport',
		'callback'               => 'roh_passport_export_personal_data',
	);
	return $exporters;
}

/**
 * Register eraser.
 */
function roh_passport_register_eraser( array $erasers ): array {
	$erasers['roh-passport'] = array(
		'eraser_friendly_name' => 'ROH Expedition Passport',
		'callback'             => 'roh_passport_erase_personal_data',
	);
	return $erasers;
}

/**
 * Exporter callback.
 */
function roh_passport_export_personal_data( string $email, int $page = 1 ): array {
	global $wpdb;
	$items = array();
	$hash  = roh_passport_email_hash( $email );
	$user  = get_user_by( 'email', $email );
	$table = roh_passport_table();

	$rows = $user
		? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id = %d OR email_hash = %s", $user->ID, $hash ), ARRAY_A )
		: $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE email_hash = %s", $hash ), ARRAY_A );
	foreach ( (array) $rows as $r ) {
		$items[] = array(
			'group_id'    => 'roh-passport-stamps',
			'group_label' => 'ROH Passport stamps',
			'item_id'     => 'roh-stamp-' . $r['id'],
			'data'        => array(
				array( 'name' => 'Expedition', 'value' => $r['expedition_id'] ),
				array( 'name' => 'Stamp', 'value' => roh_passport_stamp_name( (string) $r['expedition_id'] ) ),
				array( 'name' => 'Order', 'value' => $r['source_order_id'] ),
				array( 'name' => 'Status', 'value' => $r['status'] ),
				array( 'name' => 'Awarded (UTC)', 'value' => (string) $r['awarded_at'] ),
				array( 'name' => 'Revoked (UTC)', 'value' => (string) $r['revoked_at'] ),
			),
		);
	}

	$signup = roh_passport_find_signup( $hash );
	if ( $signup ) {
		$consents = (array) get_post_meta( $signup, '_roh_pp_consents', true );
		$items[]  = array(
			'group_id'    => 'roh-passport-signup',
			'group_label' => 'ROH Passport signup',
			'item_id'     => 'roh-signup-' . $signup,
			'data'        => array(
				array( 'name' => 'E-mail', 'value' => (string) get_post_meta( $signup, '_roh_pp_email', true ) ),
				array( 'name' => 'Status', 'value' => (string) get_post_meta( $signup, '_roh_pp_status', true ) ),
				array( 'name' => 'Expedition updates', 'value' => ! empty( $consents['expedition_updates'] ) ? 'yes' : 'no' ),
				array( 'name' => 'Documentary releases', 'value' => ! empty( $consents['documentary_releases'] ) ? 'yes' : 'no' ),
				array( 'name' => 'Confirmed (UTC)', 'value' => (string) get_post_meta( $signup, '_roh_pp_confirmed_at', true ) ),
			),
		);
	}

	if ( $user ) {
		$prefs   = roh_passport_get_prefs( $user->ID );
		$data    = array(
			array( 'name' => 'Expedition updates', 'value' => $prefs['expedition_updates'] ? 'yes' : 'no' ),
			array( 'name' => 'Documentary releases', 'value' => $prefs['documentary_releases'] ? 'yes' : 'no' ),
			array( 'name' => 'Milestone alerts for', 'value' => implode( ', ', $prefs['milestone_expeditions'] ) ),
		);
		foreach ( roh_passport_user_votes( $user->ID ) as $round => $proposal ) {
			$data[] = array( 'name' => 'Vote (' . $round . ')', 'value' => $proposal );
		}
		$items[] = array(
			'group_id'    => 'roh-passport-prefs',
			'group_label' => 'ROH Passport preferences and votes',
			'item_id'     => 'roh-prefs-' . $user->ID,
			'data'        => $data,
		);
	}

	return array(
		'data' => $items,
		'done' => true,
	);
}

/**
 * Eraser callback.
 */
function roh_passport_erase_personal_data( string $email, int $page = 1 ): array {
	global $wpdb;
	$removed = false;
	$hash    = roh_passport_email_hash( $email );
	$user    = get_user_by( 'email', $email );
	$table   = roh_passport_table();

	$n = $wpdb->query( $wpdb->prepare( "DELETE FROM {$table} WHERE email_hash = %s", $hash ) );
	if ( $user ) {
		$n += (int) $wpdb->query( $wpdb->prepare( "DELETE FROM {$table} WHERE user_id = %d", $user->ID ) );
		delete_user_meta( $user->ID, 'roh_passport_prefs' );
		foreach ( array_keys( roh_passport_user_votes( $user->ID ) ) as $round ) {
			delete_user_meta( $user->ID, roh_passport_vote_meta_key( $round ) );
			$removed = true;
		}
	}
	$removed = $removed || $n > 0;

	$signup = roh_passport_find_signup( $hash );
	if ( $signup ) {
		wp_delete_post( $signup, true );
		$removed = true;
	}

	return array(
		'items_removed'  => $removed,
		'items_retained' => false,
		'messages'       => array(),
		'done'           => true,
	);
}

/**
 * Suggested privacy policy text.
 */
function roh_passport_privacy_policy_text(): void {
	if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
		return;
	}
	wp_add_privacy_policy_content(
		'ROH Expedition Passport',
		wp_kses_post(
			'<p>When you sign up for the free ROH Expedition Passport we store your e-mail address and the e-mail topics you consented to. We send one confirmation e-mail and only send updates after you confirm. When an order settles we record a passport stamp linked to your account (or a one-way hash of your e-mail for guest orders). Stamps have no monetary value. You can export or erase this data at any time.</p>'
		)
	);
}
