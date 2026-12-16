<?php
/**
 * REST API: zuo/v1.
 *
 * GET  /universe   Public portfolio payload (published content only).
 * GET  /economics  Production economics for given parameters (server-side twin of the JS calculator).
 * POST /inquiry    Submit an inquiry (signed time token + honeypot + rate limit).
 * GET  /form-token Fresh time token for cached pages.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'zuo/v1',
			'/universe',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static fn() => rest_ensure_response( zuo_universe_payload() ),
			)
		);

		$num = static fn( $min, $max ) => array(
			'type'              => 'number',
			'required'          => false,
			'minimum'           => $min,
			'maximum'           => $max,
		);
		register_rest_route(
			'zuo/v1',
			'/economics',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'args'                => array(
					'duration' => $num( 1, 7200 ),
					'hours'    => $num( 0, 1000 ),
					'cost'     => $num( 0, 10000000 ),
					'revenue'  => $num( 0, 10000000 ),
					'episodes' => $num( 1, 1000 ),
				),
				'callback'            => static function ( WP_REST_Request $r ) {
					$in = array();
					foreach ( array( 'duration', 'hours', 'cost', 'revenue', 'episodes' ) as $k ) {
						if ( null !== $r->get_param( $k ) ) {
							$in[ $k ] = (float) $r->get_param( $k );
						}
					}
					return rest_ensure_response( zuo_economics( $in ) );
				},
			)
		);

		register_rest_route(
			'zuo/v1',
			'/form-token',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					$res = rest_ensure_response( array( 'token' => zuo_form_token() ) );
					$res->header( 'Cache-Control', 'no-store' );
					return $res;
				},
			)
		);

		register_rest_route(
			'zuo/v1',
			'/inquiry',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true',
				'callback'            => static function ( WP_REST_Request $r ) {
					$params = $r->get_json_params();
					if ( ! is_array( $params ) ) {
						$params = $r->get_body_params();
					}
					$result = zuo_process_inquiry( is_array( $params ) ? $params : array() );
					$code   = $result['ok'] ? 201 : ( isset( $result['errors']['form'] ) && 'rate' === $result['errors']['form'] ? 429 : 422 );
					unset( $result['id'] );
					return new WP_REST_Response( $result, $code );
				},
			)
		);
	}
);

/** Never expose inquiry data or user enumeration through core endpoints. */
add_filter(
	'rest_endpoints',
	static function ( array $endpoints ) {
		if ( ! current_user_can( 'list_users' ) ) {
			unset( $endpoints['/wp/v2/users'], $endpoints['/wp/v2/users/(?P<id>[\d]+)'] );
		}
		return $endpoints;
	}
);
