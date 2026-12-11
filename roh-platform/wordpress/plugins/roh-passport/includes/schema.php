<?php
/**
 * Versioned schema migrations for roh_passport_stamps.
 *
 * SQLite-compatible: dbDelta CREATE TABLE, no ENUM / JSON / triggers.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

/**
 * Stamps table name.
 */
function roh_passport_table(): string {
	global $wpdb;
	return $wpdb->prefix . 'roh_passport_stamps';
}

/**
 * Migrations keyed by target version. Each one must be idempotent.
 *
 * @return array<int, callable>
 */
function roh_passport_migrations(): array {
	return array(
		1 => static function () {
			global $wpdb;
			require_once ABSPATH . 'wp-admin/includes/upgrade.php';
			$table   = roh_passport_table();
			$collate = $wpdb->get_charset_collate();
			// status: active|revoked (validated in PHP; no ENUM for SQLite portability).
			dbDelta(
				"CREATE TABLE {$table} (
 id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
 user_id bigint(20) unsigned NOT NULL DEFAULT 0,
 email_hash varchar(128) NOT NULL DEFAULT '',
 expedition_id varchar(16) NOT NULL DEFAULT '',
 stamp_key varchar(100) NOT NULL DEFAULT '',
 source_order_id bigint(20) unsigned NOT NULL DEFAULT 0,
 status varchar(20) NOT NULL DEFAULT 'active',
 awarded_at datetime NULL,
 revoked_at datetime NULL,
 PRIMARY KEY  (id),
 UNIQUE KEY user_exp_order (user_id,expedition_id,source_order_id),
 KEY email_hash (email_hash),
 KEY source_order_id (source_order_id),
 KEY status (status)
) {$collate};"
			);
		},
	);
}

/**
 * Apply all migrations above the stored version.
 */
function roh_passport_migrate(): void {
	$current = (int) get_option( 'roh_passport_db_version', 0 );
	foreach ( roh_passport_migrations() as $version => $migration ) {
		if ( $version > $current ) {
			$migration();
			update_option( 'roh_passport_db_version', $version, true );
			$current = $version;
		}
	}
}
