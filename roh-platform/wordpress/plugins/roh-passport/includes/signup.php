<?php
/**
 * Free passport signup with double opt-in.
 *
 * Signups are stored as private posts of type `roh_pp_signup` (not public, not in REST,
 * not queryable). The post title is the e-mail hash; the address itself is kept in
 * private meta only so confirmation / update e-mails can be sent. The opt-in token is
 * never stored in plaintext — only an HMAC of it.
 *
 * No purchase is required to sign up, vote or read public content.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

const ROH_PASSPORT_SIGNUP_CPT       = 'roh_pp_signup';
const ROH_PASSPORT_TOKEN_TTL        = 2 * DAY_IN_SECONDS;
const ROH_PASSPORT_CONSENT_KEYS     = array( 'expedition_updates', 'documentary_releases' );
const ROH_PASSPORT_SIGNUP_IP_LIMIT  = 5;   // Per IP per hour.
const ROH_PASSPORT_SIGNUP_EML_LIMIT = 3;   // Per e-mail per hour.

add_action( 'init', 'roh_passport_register_signup_cpt' );

/**
 * Private storage CPT.
 */
function roh_passport_register_signup_cpt(): void {
	register_post_type(
		ROH_PASSPORT_SIGNUP_CPT,
		array(
			'label'               => 'Passport signups',
			'public'              => false,
			'publicly_queryable'  => false,
			'exclude_from_search' => true,
			'show_ui'             => false,
			'show_in_rest'        => false,
			'rewrite'             => false,
			'query_var'           => false,
			'supports'            => array( 'title' ),
			'capability_type'     => 'post',
			'map_meta_cap'        => true,
		)
	);
}

/**
 * HMAC of an opt-in token.
 */
function roh_passport_token_hash( string $token ): string {
	return hash_hmac( 'sha256', $token, wp_salt( 'nonce' ) );
}

/**
 * Simple transient-based counter. Returns false when the limit is exceeded.
 */
function roh_passport_rate_limit( string $bucket, int $limit, int $window = HOUR_IN_SECONDS ): bool {
	$key   = 'roh_pp_rl_' . md5( $bucket . wp_salt( 'nonce' ) );
	$count = (int) get_transient( $key );
	if ( $count >= $limit ) {
		return false;
	}
	set_transient( $key, $count + 1, $window );
	return true;
}

/**
 * Find a signup post id by e-mail hash.
 */
function roh_passport_find_signup( string $email_hash ): int {
	$ids = get_posts(
		array(
			'post_type'        => ROH_PASSPORT_SIGNUP_CPT,
			'post_status'      => 'private',
			'title'            => $email_hash,
			'fields'           => 'ids',
			'posts_per_page'   => 1,
			'no_found_rows'    => true,
			'suppress_filters' => true,
		)
	);
	return $ids ? (int) $ids[0] : 0;
}

/**
 * Create / refresh a signup and send the confirmation e-mail.
 *
 * Always returns the same public shape so the endpoint cannot be used to discover
 * whether an address is already registered.
 *
 * @param string $email    Address.
 * @param array  $consents Map of consent key => bool.
 * @param int    $user_id  Logged-in user (optional).
 * @return array{ok:bool,signup_id:int,token:string}|WP_Error  Token is returned for the mailer/tests only, never exposed via REST.
 */
function roh_passport_create_signup( string $email, array $consents, int $user_id = 0 ) {
	$email = sanitize_email( $email );
	if ( ! is_email( $email ) ) {
		return new WP_Error( 'roh_passport_invalid_email', 'Please enter a valid e-mail address.', array( 'status' => 400 ) );
	}
	$hash = roh_passport_email_hash( $email );
	if ( ! roh_passport_rate_limit( 'email:' . $hash, ROH_PASSPORT_SIGNUP_EML_LIMIT ) ) {
		return new WP_Error( 'roh_passport_rate_limited', 'Too many requests. Please try again later.', array( 'status' => 429 ) );
	}
	$clean = array();
	foreach ( ROH_PASSPORT_CONSENT_KEYS as $key ) {
		$clean[ $key ] = ! empty( $consents[ $key ] );
	}

	$post_id = roh_passport_find_signup( $hash );
	if ( ! $post_id ) {
		$post_id = wp_insert_post(
			array(
				'post_type'   => ROH_PASSPORT_SIGNUP_CPT,
				'post_status' => 'private',
				'post_title'  => $hash,
				'post_author' => 0,
			),
			true
		);
		if ( is_wp_error( $post_id ) ) {
			return $post_id;
		}
		update_post_meta( $post_id, '_roh_pp_email', $email );
		update_post_meta( $post_id, '_roh_pp_status', 'pending' );
		update_post_meta( $post_id, '_roh_pp_consents', array_fill_keys( ROH_PASSPORT_CONSENT_KEYS, false ) );
	}
	if ( $user_id > 0 ) {
		update_post_meta( $post_id, '_roh_pp_user_id', $user_id );
	}

	// Consents only take effect after the address owner confirms.
	$token = bin2hex( random_bytes( 32 ) );
	update_post_meta( $post_id, '_roh_pp_pending_consents', $clean );
	update_post_meta( $post_id, '_roh_pp_token_hash', roh_passport_token_hash( $token ) );
	update_post_meta( $post_id, '_roh_pp_token_expires', time() + ROH_PASSPORT_TOKEN_TTL );
	update_post_meta( $post_id, '_roh_pp_requested_at', current_time( 'mysql', true ) );

	$link = add_query_arg(
		array(
			'sid'   => (int) $post_id,
			'token' => $token,
		),
		rest_url( 'roh/v1/passport/confirm' )
	);
	$body = "Welcome to THE ROH EXPEDITION PASSPORT.\n\n"
		. "Please confirm your e-mail preferences by opening this link (valid for 48 hours):\n{$link}\n\n"
		. "If you did not request this, ignore this message — nothing will be sent to you.\n\n"
		. ROH_PASSPORT_DISCLAIMER;
	wp_mail( $email, 'Confirm your ROH Expedition Passport', $body );

	return array(
		'ok'        => true,
		'signup_id' => (int) $post_id,
		'token'     => $token,
	);
}

/**
 * Confirm a signup with its token.
 *
 * @return true|WP_Error
 */
function roh_passport_confirm_signup( int $signup_id, string $token ) {
	$post = get_post( $signup_id );
	if ( ! $post || ROH_PASSPORT_SIGNUP_CPT !== $post->post_type ) {
		return new WP_Error( 'roh_passport_invalid_token', 'This confirmation link is invalid or has expired.', array( 'status' => 400 ) );
	}
	$stored  = (string) get_post_meta( $signup_id, '_roh_pp_token_hash', true );
	$expires = (int) get_post_meta( $signup_id, '_roh_pp_token_expires', true );
	if ( '' === $stored || $expires < time() || ! hash_equals( $stored, roh_passport_token_hash( $token ) ) ) {
		return new WP_Error( 'roh_passport_invalid_token', 'This confirmation link is invalid or has expired.', array( 'status' => 400 ) );
	}
	$pending = get_post_meta( $signup_id, '_roh_pp_pending_consents', true );
	update_post_meta( $signup_id, '_roh_pp_consents', is_array( $pending ) ? $pending : array() );
	update_post_meta( $signup_id, '_roh_pp_status', 'confirmed' );
	update_post_meta( $signup_id, '_roh_pp_confirmed_at', current_time( 'mysql', true ) );
	delete_post_meta( $signup_id, '_roh_pp_token_hash' );
	delete_post_meta( $signup_id, '_roh_pp_token_expires' );
	delete_post_meta( $signup_id, '_roh_pp_pending_consents' );
	do_action( 'roh_passport_signup_confirmed', $signup_id );
	return true;
}

/**
 * Notification preferences of a logged-in user.
 */
function roh_passport_get_prefs( int $user_id ): array {
	$prefs = get_user_meta( $user_id, 'roh_passport_prefs', true );
	$prefs = is_array( $prefs ) ? $prefs : array();
	return array(
		'expedition_updates'    => ! empty( $prefs['expedition_updates'] ),
		'documentary_releases'  => ! empty( $prefs['documentary_releases'] ),
		'milestone_expeditions' => array_values( array_map( 'strval', (array) ( $prefs['milestone_expeditions'] ?? array() ) ) ),
	);
}

/**
 * Save notification preferences (only known expeditions are kept).
 */
function roh_passport_save_prefs( int $user_id, array $input ): array {
	$known = array_keys( roh_passport_expeditions() );
	$exps  = array_values( array_intersect( array_map( 'strval', (array) ( $input['milestone_expeditions'] ?? array() ) ), $known ) );
	$prefs = array(
		'expedition_updates'    => ! empty( $input['expedition_updates'] ),
		'documentary_releases'  => ! empty( $input['documentary_releases'] ),
		'milestone_expeditions' => $exps,
	);
	update_user_meta( $user_id, 'roh_passport_prefs', $prefs );
	return $prefs;
}
