<?php
/**
 * Append-only audit log. Every approval, block, preview-link and settings
 * change is recorded with who did it and when. There is deliberately no
 * update or delete API. No IP addresses or user agents are stored.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Audit_Log {

	public static function table(): string {
		global $wpdb;
		return $wpdb->prefix . 'bc_audit_log';
	}

	public static function install(): void {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$charset = $wpdb->get_charset_collate();
		dbDelta(
			'CREATE TABLE ' . self::table() . " (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			created_at datetime NOT NULL,
			user_id bigint(20) unsigned NOT NULL DEFAULT 0,
			actor varchar(60) NOT NULL DEFAULT '',
			action varchar(64) NOT NULL,
			object_type varchar(32) NOT NULL DEFAULT '',
			object_id bigint(20) unsigned NOT NULL DEFAULT 0,
			details longtext NULL,
			PRIMARY KEY  (id),
			KEY action (action),
			KEY object (object_type,object_id)
		) $charset;"
		);
	}

	/**
	 * Record an event.
	 *
	 * @param string               $action      Dotted action name, e.g. product.approved_published.
	 * @param string               $object_type product|preview_link|settings|site|export|plugin.
	 * @param int                  $object_id   Related object ID (0 if none).
	 * @param array<string, mixed> $details     Small JSON-able context. Never personal data.
	 */
	public static function record( string $action, string $object_type = '', int $object_id = 0, array $details = array() ): int {
		global $wpdb;
		$user  = wp_get_current_user();
		$actor = $user && $user->exists() ? $user->user_login : ( ( defined( 'WP_CLI' ) && WP_CLI ) ? 'wp-cli' : 'system' );
		$wpdb->insert( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			self::table(),
			array(
				'created_at'  => current_time( 'mysql', true ),
				'user_id'     => $user ? (int) $user->ID : 0,
				'actor'       => substr( $actor, 0, 60 ),
				'action'      => substr( $action, 0, 64 ),
				'object_type' => substr( $object_type, 0, 32 ),
				'object_id'   => $object_id,
				'details'     => $details ? wp_json_encode( $details ) : null,
			),
			array( '%s', '%d', '%s', '%s', '%s', '%d', '%s' )
		);
		do_action( 'bc_core_audit_recorded', $action, $object_type, $object_id, $details );
		return (int) $wpdb->insert_id;
	}

	/**
	 * Newest-first page of entries.
	 *
	 * @return array<int, object>
	 */
	public static function query( int $limit = 50, int $offset = 0, string $action_prefix = '' ): array {
		global $wpdb;
		$table = self::table();
		if ( $action_prefix ) {
			return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE action LIKE %s ORDER BY id DESC LIMIT %d OFFSET %d", $wpdb->esc_like( $action_prefix ) . '%', $limit, $offset ) ); // phpcs:ignore
		}
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} ORDER BY id DESC LIMIT %d OFFSET %d", $limit, $offset ) ); // phpcs:ignore
	}

	public static function count(): int {
		global $wpdb;
		return (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . self::table() ); // phpcs:ignore
	}
}
