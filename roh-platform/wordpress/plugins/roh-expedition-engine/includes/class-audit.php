<?php
/**
 * Append-only audit log.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Audit {

	public static function log( string $action, string $object_type, string $object_id = '', array $context = array() ): void {
		global $wpdb;
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
		$wpdb->insert(
			Schema::table( 'audit_log' ),
			array(
				'action'        => substr( sanitize_key( $action ), 0, 64 ),
				'object_type'   => substr( sanitize_key( $object_type ), 0, 32 ),
				'object_id'     => substr( (string) $object_id, 0, 64 ),
				'actor_user_id' => get_current_user_id(),
				// Hash, never store raw IP addresses.
				'actor_ip_hash' => '' === $ip ? '' : hash_hmac( 'sha256', $ip, wp_salt( 'auth' ) ),
				'context'       => wp_json_encode( $context ),
				'created_at'    => current_time( 'mysql', true ),
			),
			array( '%s', '%s', '%s', '%d', '%s', '%s', '%s' )
		);
	}

	public static function recent( int $limit = 50, array $filter = array() ): array {
		global $wpdb;
		$table = Schema::table( 'audit_log' );
		$where = '1=1';
		$args  = array();
		if ( ! empty( $filter['object_type'] ) ) {
			$where .= ' AND object_type = %s';
			$args[] = $filter['object_type'];
		}
		$args[] = max( 1, min( 500, $limit ) );
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE {$where} ORDER BY id DESC LIMIT %d", $args ), ARRAY_A );
	}
}
