<?php
/**
 * REST endpoints (namespace roh/v1).
 *
 * Public endpoints never return personal data. Logged-in endpoints use WordPress
 * cookie auth (X-WP-Nonce: wp_rest) or application passwords.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

add_action( 'rest_api_init', 'roh_passport_register_routes' );

/**
 * Permission: logged-in user.
 *
 * @return true|WP_Error
 */
function roh_passport_require_login() {
	if ( is_user_logged_in() ) {
		return true;
	}
	return new WP_Error( 'rest_forbidden', 'Please log in to view your passport.', array( 'status' => rest_authorization_required_code() ) );
}

/**
 * Client IP for rate-limiting only (REMOTE_ADDR; proxy headers are not trusted). Never stored.
 */
function roh_passport_client_ip(): string {
	return isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : 'unknown';
}

/**
 * Routes.
 */
function roh_passport_register_routes(): void {
	register_rest_route(
		'roh/v1',
		'/passport/signup',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'roh_passport_rest_signup',
			'permission_callback' => '__return_true', // Public by design: rate-limited per IP and per address, double opt-in.
			'args'                => array(
				'email'                => array(
					'type'              => 'string',
					'required'          => true,
					'sanitize_callback' => 'sanitize_email',
					'validate_callback' => static fn( $v ) => is_string( $v ) && is_email( $v ) ? true : new WP_Error( 'rest_invalid_param', 'Invalid e-mail.' ),
				),
				'expedition_updates'   => array(
					'type'    => 'boolean',
					'default' => false,
				),
				'documentary_releases' => array(
					'type'    => 'boolean',
					'default' => false,
				),
				'website'              => array( // Honeypot: must be empty.
					'type'              => 'string',
					'default'           => '',
					'sanitize_callback' => 'sanitize_text_field',
				),
			),
		)
	);

	register_rest_route(
		'roh/v1',
		'/passport/confirm',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'roh_passport_rest_confirm',
			'permission_callback' => '__return_true', // The token is the credential.
			'args'                => array(
				'sid'   => array(
					'type'     => 'integer',
					'required' => true,
					'minimum'  => 1,
				),
				'token' => array(
					'type'     => 'string',
					'required' => true,
					'pattern'  => '^[a-f0-9]{64}$',
				),
			),
		)
	);

	register_rest_route(
		'roh/v1',
		'/passport/me',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'roh_passport_rest_me',
			'permission_callback' => 'roh_passport_require_login',
		)
	);

	register_rest_route(
		'roh/v1',
		'/passport/vote',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'roh_passport_rest_vote',
			'permission_callback' => 'roh_passport_require_login',
			'args'                => array(
				'proposal' => array(
					'type'              => 'string',
					'required'          => true,
					'sanitize_callback' => 'sanitize_key',
				),
			),
		)
	);

	register_rest_route(
		'roh/v1',
		'/passport/proposals',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'roh_passport_rest_proposals',
			'permission_callback' => '__return_true', // Public, aggregate counts only.
		)
	);

	register_rest_route(
		'roh/v1',
		'/passport/preferences',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'roh_passport_rest_prefs',
			'permission_callback' => 'roh_passport_require_login',
			'args'                => array(
				'expedition_updates'    => array( 'type' => 'boolean', 'default' => false ),
				'documentary_releases'  => array( 'type' => 'boolean', 'default' => false ),
				'milestone_expeditions' => array(
					'type'    => 'array',
					'items'   => array(
						'type'    => 'string',
						'pattern' => '^[0-9A-Za-z_-]{1,16}$',
					),
					'default' => array(),
				),
			),
		)
	);
}

/**
 * POST /passport/signup
 */
function roh_passport_rest_signup( WP_REST_Request $req ) {
	$generic = array(
		'ok'      => true,
		'message' => 'If the address is valid, we have sent a confirmation e-mail. Your preferences take effect once you confirm.',
	);
	if ( '' !== (string) $req['website'] ) {
		return rest_ensure_response( $generic ); // Silently drop bots.
	}
	if ( ! roh_passport_rate_limit( 'ip:' . roh_passport_client_ip(), ROH_PASSPORT_SIGNUP_IP_LIMIT ) ) {
		return new WP_Error( 'roh_passport_rate_limited', 'Too many requests. Please try again later.', array( 'status' => 429 ) );
	}
	$result = roh_passport_create_signup(
		(string) $req['email'],
		array(
			'expedition_updates'   => (bool) $req['expedition_updates'],
			'documentary_releases' => (bool) $req['documentary_releases'],
		),
		get_current_user_id()
	);
	if ( is_wp_error( $result ) && 'roh_passport_rate_limited' !== $result->get_error_code() && 'roh_passport_invalid_email' !== $result->get_error_code() ) {
		return rest_ensure_response( $generic ); // Do not leak internal state.
	}
	if ( is_wp_error( $result ) ) {
		return $result;
	}
	return rest_ensure_response( $generic );
}

/**
 * GET /passport/confirm
 */
function roh_passport_rest_confirm( WP_REST_Request $req ) {
	$res = roh_passport_confirm_signup( (int) $req['sid'], (string) $req['token'] );
	$ok  = true === $res;
	$url = (string) apply_filters( 'roh_passport_confirm_redirect', add_query_arg( 'roh_passport', $ok ? 'confirmed' : 'invalid', home_url( '/' ) ), $ok );
	$out = new WP_REST_Response( array( 'confirmed' => $ok ), $ok ? 302 : 400 );
	$out->header( 'Location', esc_url_raw( $url ) );
	return $out;
}

/**
 * Full passport payload for a user.
 */
function roh_passport_payload( int $user_id ): array {
	$stamps = array();
	foreach ( roh_passport_get_stamps( $user_id, true ) as $s ) {
		$exp      = roh_passport_expedition( $s['expedition_id'] );
		$stamps[] = array(
			'expedition_id'    => $s['expedition_id'],
			'expedition_title' => $exp['title'] ?? $s['expedition_id'],
			'stamp'            => roh_passport_stamp_name( $s['expedition_id'] ),
			'stamp_key'        => $s['stamp_key'],
			'awarded_at'       => $s['awarded_at'] ? mysql_to_rfc3339( $s['awarded_at'] ) : null,
		);
	}
	$collected = roh_passport_collected_expeditions( $user_id );
	$map       = array();
	foreach ( roh_passport_expeditions() as $id => $exp ) {
		if ( ! isset( $exp['lat'], $exp['lng'] ) ) {
			continue;
		}
		$map[] = array(
			'expedition_id'   => (string) $id,
			'title'           => (string) ( $exp['title'] ?? $id ),
			'country'         => (string) ( $exp['country'] ?? '' ),
			'lat'             => (float) $exp['lat'],
			'lng'             => (float) $exp['lng'],
			'collected'       => in_array( (string) $id, $collected, true ),
			'location_status' => (string) ( $exp['location_status'] ?? 'provisional' ),
		);
	}
	return array(
		'stamps'      => $stamps,
		'collections' => $collected,
		'level'       => roh_passport_user_level( $user_id ),
		'levels'      => roh_passport_level_definitions(),
		'badges'      => roh_passport_user_badges( $user_id ),
		'votes'       => roh_passport_user_votes( $user_id ),
		'map'         => $map,
		'preferences' => roh_passport_get_prefs( $user_id ),
		'disclaimer'  => ROH_PASSPORT_DISCLAIMER,
	);
}

/**
 * GET /passport/me
 */
function roh_passport_rest_me( WP_REST_Request $req ) {
	return rest_ensure_response( roh_passport_payload( get_current_user_id() ) );
}

/**
 * POST /passport/vote
 */
function roh_passport_rest_vote( WP_REST_Request $req ) {
	$uid = get_current_user_id();
	if ( ! roh_passport_rate_limit( 'vote:' . $uid, 20, MINUTE_IN_SECONDS ) ) {
		return new WP_Error( 'roh_passport_rate_limited', 'Too many requests.', array( 'status' => 429 ) );
	}
	$res = roh_passport_cast_vote( $uid, (string) $req['proposal'] );
	if ( is_wp_error( $res ) ) {
		return $res;
	}
	return rest_ensure_response(
		array(
			'ok'    => true,
			'votes' => roh_passport_user_votes( $uid ),
		)
	);
}

/**
 * GET /passport/proposals
 */
function roh_passport_rest_proposals( WP_REST_Request $req ) {
	$data          = roh_passport_get_proposals();
	$data['tally'] = roh_passport_vote_tally();
	$data['note']  = 'Proposals are ideas for future expeditions. Voting is free, needs no purchase, and does not commit ROH to any destination. All destinations are provisional until research and owner review.';
	return rest_ensure_response( $data );
}

/**
 * POST /passport/preferences
 */
function roh_passport_rest_prefs( WP_REST_Request $req ) {
	$uid = get_current_user_id();
	if ( ! roh_passport_rate_limit( 'prefs:' . $uid, 30, MINUTE_IN_SECONDS ) ) {
		return new WP_Error( 'roh_passport_rate_limited', 'Too many requests.', array( 'status' => 429 ) );
	}
	return rest_ensure_response(
		array(
			'ok'          => true,
			'preferences' => roh_passport_save_prefs(
				$uid,
				array(
					'expedition_updates'    => (bool) $req['expedition_updates'],
					'documentary_releases'  => (bool) $req['documentary_releases'],
					'milestone_expeditions' => (array) $req['milestone_expeditions'],
				)
			),
		)
	);
}
