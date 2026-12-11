<?php
/**
 * Versioned schema migrations for the engine's transactional tables.
 * Always uses the installation's real $wpdb->prefix.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Schema {

	public const VERSION = 2;
	public const OPTION  = 'roh_engine_db_version';

	public static function table( string $name ): string {
		global $wpdb;
		return $wpdb->prefix . 'roh_' . $name;
	}

	public static function maybe_migrate(): void {
		$current = (int) get_option( self::OPTION, 0 );
		if ( $current >= self::VERSION ) {
			return;
		}
		self::migrate( $current );
	}

	/**
	 * Each migration step is idempotent (dbDelta) and runs in order.
	 */
	public static function migrate( int $from ): void {
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		global $wpdb;
		$charset = $wpdb->get_charset_collate();

		if ( $from < 1 ) {
			$ledger = self::table( 'funding_ledger' );
			dbDelta(
				"CREATE TABLE {$ledger} (
				ledger_entry_id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				idempotency_key varchar(64) NOT NULL,
				order_id bigint(20) unsigned NOT NULL DEFAULT 0,
				order_line_id bigint(20) unsigned NOT NULL DEFAULT 0,
				expedition_id varchar(16) NOT NULL,
				product_id bigint(20) unsigned NOT NULL DEFAULT 0,
				sku varchar(64) NOT NULL DEFAULT '',
				quantity int(11) NOT NULL DEFAULT 0,
				currency char(3) NOT NULL DEFAULT 'USD',
				gross_revenue bigint(20) NOT NULL DEFAULT 0,
				discounts bigint(20) NOT NULL DEFAULT 0,
				refunds bigint(20) NOT NULL DEFAULT 0,
				production_cost bigint(20) NOT NULL DEFAULT 0,
				processing_fee bigint(20) NOT NULL DEFAULT 0,
				fulfillment_cost bigint(20) NOT NULL DEFAULT 0,
				reserve_amount bigint(20) NOT NULL DEFAULT 0,
				net_contribution bigint(20) NOT NULL DEFAULT 0,
				expedition_allocation bigint(20) NOT NULL DEFAULT 0,
				operating_allocation bigint(20) NOT NULL DEFAULT 0,
				cost_is_estimate tinyint(1) NOT NULL DEFAULT 0,
				transaction_status varchar(20) NOT NULL DEFAULT 'sale',
				settlement_status varchar(20) NOT NULL DEFAULT 'pending',
				reconciliation_status varchar(20) NOT NULL DEFAULT 'unreconciled',
				source_event varchar(64) NOT NULL DEFAULT '',
				customer_ref varchar(64) NOT NULL DEFAULT '',
				is_demo tinyint(1) NOT NULL DEFAULT 0,
				meta longtext NULL,
				created_at datetime NOT NULL,
				settled_at datetime NULL,
				PRIMARY KEY  (ledger_entry_id),
				UNIQUE KEY idempotency_key (idempotency_key),
				KEY order_line (order_id,order_line_id),
				KEY expedition_settlement (expedition_id,settlement_status)
				) {$charset};"
			);

			$events = self::table( 'milestone_events' );
			dbDelta(
				"CREATE TABLE {$events} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				expedition_id varchar(16) NOT NULL,
				milestone_key varchar(32) NOT NULL,
				from_status varchar(20) NOT NULL DEFAULT '',
				to_status varchar(20) NOT NULL,
				reason text NULL,
				allocated_settled bigint(20) NOT NULL DEFAULT 0,
				actor_user_id bigint(20) unsigned NOT NULL DEFAULT 0,
				created_at datetime NOT NULL,
				PRIMARY KEY  (id),
				KEY expedition_milestone (expedition_id,milestone_key)
				) {$charset};"
			);

			$budgets = self::table( 'expedition_budgets' );
			dbDelta(
				"CREATE TABLE {$budgets} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				expedition_id varchar(16) NOT NULL,
				category varchar(32) NOT NULL,
				label varchar(191) NOT NULL,
				currency char(3) NOT NULL DEFAULT 'USD',
				estimate_minor bigint(20) NOT NULL DEFAULT 0,
				committed_minor bigint(20) NOT NULL DEFAULT 0,
				spent_minor bigint(20) NOT NULL DEFAULT 0,
				estimate_status varchar(20) NOT NULL DEFAULT 'placeholder',
				status varchar(20) NOT NULL DEFAULT 'estimate',
				approval_ref varchar(64) NOT NULL DEFAULT '',
				note text NULL,
				created_by bigint(20) unsigned NOT NULL DEFAULT 0,
				created_at datetime NOT NULL,
				updated_at datetime NOT NULL,
				PRIMARY KEY  (id),
				KEY expedition_id (expedition_id)
				) {$charset};"
			);

			$audit = self::table( 'audit_log' );
			dbDelta(
				"CREATE TABLE {$audit} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				action varchar(64) NOT NULL,
				object_type varchar(32) NOT NULL,
				object_id varchar(64) NOT NULL DEFAULT '',
				actor_user_id bigint(20) unsigned NOT NULL DEFAULT 0,
				actor_ip_hash varchar(64) NOT NULL DEFAULT '',
				context longtext NULL,
				created_at datetime NOT NULL,
				PRIMARY KEY  (id),
				KEY object_lookup (object_type,object_id),
				KEY action (action)
				) {$charset};"
			);
		}

		if ( $from < 2 ) {
			$hooks = self::table( 'webhook_events' );
			dbDelta(
				"CREATE TABLE {$hooks} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				event_id varchar(128) NOT NULL,
				source varchar(32) NOT NULL,
				event_type varchar(64) NOT NULL,
				payload_hash char(64) NOT NULL,
				status varchar(20) NOT NULL DEFAULT 'received',
				received_at datetime NOT NULL,
				processed_at datetime NULL,
				PRIMARY KEY  (id),
				UNIQUE KEY source_event (source,event_id)
				) {$charset};"
			);
		}

		update_option( self::OPTION, self::VERSION, false );
		if ( function_exists( 'roh_audit' ) ) {
			roh_audit( 'schema_migrated', 'schema', 'engine', array( 'from' => $from, 'to' => self::VERSION ) );
		}
	}
}
