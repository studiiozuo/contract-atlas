<?php
/**
 * Plugin Name: BATHTUB CEOs · Catalogue sync (one-time)
 * Description: Runs the BATHTUB CEOs Core draft catalogue import once on activation. Deactivate and delete it afterwards.
 * Version: 1.0.0
 * Author: BATHTUB CEOs
 *
 * WP-CLI is not reachable on this host, so this runs the same code path as
 * the admin "Import Drop 001" button (BC_Catalog::import), as the founder:
 *   - new catalogue rows become DRAFT products, supplier "unconfirmed",
 *     every variation out of stock;
 *   - existing products keep their status; live prices are never touched;
 *   - featured flags follow the catalogue;
 *   - the import is written to the BATHTUB CEOs audit log.
 * It does not publish anything, enable ordering or enable payments.
 *
 * @package BathtubCEOsCatalogSync
 */

defined( 'ABSPATH' ) || exit;

register_activation_hook( __FILE__, 'bc_catalog_sync_run' );

function bc_catalog_sync_run(): void {
	if ( ! class_exists( 'BC_Catalog' ) || ! class_exists( 'BC_Audit_Log' ) || ! function_exists( 'wc_get_product' ) ) {
		bc_catalog_sync_report( 'BATHTUB CEOs Core or WooCommerce is not active: nothing imported' );
		return;
	}
	$founder = 0;
	foreach ( get_users( array( 'role' => 'administrator', 'orderby' => 'ID', 'order' => 'ASC', 'fields' => 'ID' ) ) as $uid ) {
		if ( defined( 'BC_CAP_APPROVE' ) && user_can( (int) $uid, BC_CAP_APPROVE ) ) {
			$founder = (int) $uid;
			break;
		}
	}
	if ( ! $founder ) {
		bc_catalog_sync_report( 'no founder account found: nothing imported' );
		return;
	}
	$prev = get_current_user_id();
	wp_set_current_user( $founder );
	if ( function_exists( 'set_time_limit' ) ) {
		@set_time_limit( 600 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
	}
	$r = BC_Catalog::import( true );
	wp_set_current_user( $prev );
	bc_catalog_sync_report( sprintf( 'created %d, updated %d, skipped %d%s', $r['created'], $r['updated'], $r['skipped'], $r['messages'] ? ' (' . implode( '; ', array_slice( $r['messages'], 0, 3 ) ) . ')' : '' ) );
}

/** Writes the result into this plugin's description, so it shows in the plugin list. */
function bc_catalog_sync_report( string $line ): void {
	$self = __FILE__;
	$src  = (string) file_get_contents( $self ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	$desc = 'Sync ran ' . gmdate( 'Y-m-d H:i' ) . ' UTC: ' . $line . '. Deactivate and delete this plugin.';
	$src  = preg_replace( '/^ \* Description: .*$/m', ' * Description: ' . str_replace( array( '*/', "\n" ), '', $desc ), $src, 1 );
	file_put_contents( $self, $src ); // phpcs:ignore WordPress.WP.AlternativeFunctions
}
