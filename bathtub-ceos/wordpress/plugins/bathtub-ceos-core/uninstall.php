<?php
/**
 * Uninstall. The audit log is a record of approvals, so it is kept unless
 * BC_CORE_DELETE_DATA is defined as true in wp-config.php.
 *
 * @package BathtubCEOsCore
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

if ( defined( 'BC_CORE_DELETE_DATA' ) && BC_CORE_DELETE_DATA ) {
	global $wpdb;
	$wpdb->query( "DROP TABLE IF EXISTS {$wpdb->prefix}bc_audit_log" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$wpdb->query( "DROP TABLE IF EXISTS {$wpdb->prefix}bc_preview_links" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	foreach ( array( 'bc_core_db_version', 'bc_core_settings', 'bc_radar_data' ) as $opt ) {
		delete_option( $opt );
	}
}
