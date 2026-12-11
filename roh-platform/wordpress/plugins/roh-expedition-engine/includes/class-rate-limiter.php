<?php
/**
 * Fixed-window rate limiter backed by transients (works with object caches when present).
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Rate_Limiter {

	/**
	 * @return bool true if the request is allowed.
	 */
	public static function hit( string $bucket, int $limit, int $window = 60 ): bool {
		$key   = 'roh_rl_' . md5( $bucket . '|' . (int) floor( time() / $window ) );
		$count = (int) get_transient( $key );
		if ( $count >= $limit ) {
			return false;
		}
		set_transient( $key, $count + 1, $window + 5 );
		return true;
	}

	public static function client_key(): string {
		$uid = get_current_user_id();
		if ( $uid ) {
			return 'u' . $uid;
		}
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : 'unknown';
		return 'ip' . md5( $ip );
	}
}
