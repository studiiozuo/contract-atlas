<?php
/**
 * Versioned migrations (option roh_hq_db_version).
 *
 * SQLite-compatible: dbDelta, no ENUM (statuses validated in PHP), JSON stored as LONGTEXT.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * Table name helper.
 *
 * @param string $name tasks|runs|approvals|assets.
 */
function roh_hq_table( string $name ): string {
	global $wpdb;
	$map = array(
		'tasks'     => 'roh_agent_tasks',
		'runs'      => 'roh_agent_runs',
		'approvals' => 'roh_approvals',
		'assets'    => 'roh_asset_registry',
	);
	return $wpdb->prefix . $map[ $name ];
}

/**
 * Migrations keyed by version; each idempotent (dbDelta).
 */
function roh_hq_migrations(): array {
	return array(
		1 => static function () {
			global $wpdb;
			require_once ABSPATH . 'wp-admin/includes/upgrade.php';
			$c = $wpdb->get_charset_collate();

			$tasks = roh_hq_table( 'tasks' );
			dbDelta(
				"CREATE TABLE {$tasks} (
 id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
 agent_key varchar(40) NOT NULL DEFAULT '',
 type varchar(60) NOT NULL DEFAULT '',
 title varchar(255) NOT NULL DEFAULT '',
 input longtext NULL,
 status varchar(20) NOT NULL DEFAULT 'queued',
 priority int(11) NOT NULL DEFAULT 50,
 executor varchar(20) NOT NULL DEFAULT 'internal',
 claimed_by varchar(100) NOT NULL DEFAULT '',
 claim_expires_at datetime NULL,
 attempts int(11) NOT NULL DEFAULT 0,
 result longtext NULL,
 error text NULL,
 created_by bigint(20) unsigned NOT NULL DEFAULT 0,
 created_at datetime NULL,
 updated_at datetime NULL,
 completed_at datetime NULL,
 PRIMARY KEY  (id),
 KEY status_priority (status,priority),
 KEY agent_status (agent_key,status),
 KEY executor_status (executor,status)
) {$c};"
			);

			$runs = roh_hq_table( 'runs' );
			dbDelta(
				"CREATE TABLE {$runs} (
 id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
 task_id bigint(20) unsigned NOT NULL DEFAULT 0,
 agent_key varchar(40) NOT NULL DEFAULT '',
 started_at datetime NULL,
 finished_at datetime NULL,
 status varchar(20) NOT NULL DEFAULT 'running',
 log longtext NULL,
 cost_minor bigint(20) NOT NULL DEFAULT 0,
 tokens bigint(20) NOT NULL DEFAULT 0,
 output_preview text NULL,
 PRIMARY KEY  (id),
 KEY task_id (task_id),
 KEY agent_status (agent_key,status)
) {$c};"
			);

			$approvals = roh_hq_table( 'approvals' );
			dbDelta(
				"CREATE TABLE {$approvals} (
 id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
 type varchar(40) NOT NULL DEFAULT '',
 title varchar(255) NOT NULL DEFAULT '',
 payload longtext NULL,
 status varchar(20) NOT NULL DEFAULT 'pending',
 requested_by_agent varchar(40) NOT NULL DEFAULT '',
 requested_at datetime NULL,
 expires_at datetime NULL,
 decided_by bigint(20) unsigned NOT NULL DEFAULT 0,
 decided_at datetime NULL,
 decision_note text NULL,
 amount_minor bigint(20) NOT NULL DEFAULT 0,
 currency varchar(3) NOT NULL DEFAULT 'USD',
 PRIMARY KEY  (id),
 KEY status_type (status,type),
 KEY requested_by_agent (requested_by_agent)
) {$c};"
			);

			$assets = roh_hq_table( 'assets' );
			dbDelta(
				"CREATE TABLE {$assets} (
 id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
 collection varchar(100) NOT NULL DEFAULT '',
 path varchar(500) NOT NULL DEFAULT '',
 kind varchar(20) NOT NULL DEFAULT 'image',
 source_references longtext NULL,
 generation_model varchar(100) NOT NULL DEFAULT '',
 generation_prompt longtext NULL,
 credit_cost int(11) NOT NULL DEFAULT 0,
 created_at datetime NULL,
 approval_status varchar(20) NOT NULL DEFAULT 'pending',
 ai_disclosure varchar(20) NOT NULL DEFAULT 'ai_generated',
 approval_id bigint(20) unsigned NOT NULL DEFAULT 0,
 PRIMARY KEY  (id),
 KEY collection (collection),
 KEY approval_status (approval_status)
) {$c};"
			);
		},
	);
}

/**
 * Apply pending migrations.
 */
function roh_hq_migrate(): void {
	$current = (int) get_option( 'roh_hq_db_version', 0 );
	foreach ( roh_hq_migrations() as $version => $migration ) {
		if ( $version > $current ) {
			$migration();
			update_option( 'roh_hq_db_version', $version, true );
			$current = $version;
		}
	}
}

/**
 * Current UTC time in MySQL format.
 */
function roh_hq_now( int $offset = 0 ): string {
	return gmdate( 'Y-m-d H:i:s', time() + $offset );
}

/**
 * JSON encode for LONGTEXT columns.
 *
 * @param mixed $value Value.
 */
function roh_hq_json( $value ): string {
	$json = wp_json_encode( $value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
	return false === $json ? '{}' : $json;
}

/**
 * JSON decode to array.
 */
function roh_hq_unjson( ?string $json ): array {
	if ( null === $json || '' === $json ) {
		return array();
	}
	$v = json_decode( $json, true );
	return is_array( $v ) ? $v : array();
}
