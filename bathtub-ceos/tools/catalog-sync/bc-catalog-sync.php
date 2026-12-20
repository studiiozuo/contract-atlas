<?php
/**
 * Plugin Name: BATHTUB CEOs · Catalogue sync (one-time)
 * Description: Runs the BATHTUB CEOs Core draft catalogue import once on activation. Deactivate and delete it afterwards.
 * Version: 1.1.0
 * Author: BATHTUB CEOs
 *
 * WP-CLI is not reachable on this host, so this runs the same code path as
 * the admin "Import Drop 001" button (BC_Catalog::import), as the founder:
 *   - new catalogue rows become DRAFT products, supplier "unconfirmed",
 *     every variation out of stock;
 *   - existing products keep their status; live prices are never touched;
 *   - featured flags follow the catalogue;
 *   - the import is written to the BATHTUB CEOs audit log.
 * REFRESH lists draft products whose images or colours changed in the catalogue:
 * their mockup images are re-attached from the theme and variations in colours
 * no longer offered are deleted. Published products are never touched there.
 * It does not publish anything, enable ordering or enable payments.
 *
 * @package BathtubCEOsCatalogSync
 */

defined( 'ABSPATH' ) || exit;

register_activation_hook( __FILE__, 'bc_catalog_sync_run' );

/** SKUs to refresh after the import (drafts only). */
const BC_CATALOG_SYNC_REFRESH = array( 'BC-D001-19' );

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
	$r     = BC_Catalog::import( true );
	$notes = array();
	foreach ( BC_CATALOG_SYNC_REFRESH as $sku ) {
		$notes[] = bc_catalog_sync_refresh( $sku );
	}
	wp_set_current_user( $prev );
	bc_catalog_sync_report( sprintf( 'created %d, updated %d, skipped %d%s; %s', $r['created'], $r['updated'], $r['skipped'], $r['messages'] ? ' (' . implode( '; ', array_slice( $r['messages'], 0, 3 ) ) . ')' : '', implode( '; ', $notes ) ) );
}

/** Re-attach a draft product's images from the catalogue and drop variations in colours it no longer offers. */
function bc_catalog_sync_refresh( string $sku ): string {
	$row = null;
	foreach ( BC_Catalog::source() as $r ) {
		if ( $r['sku'] === $sku ) {
			$row = $r;
		}
	}
	$id      = wc_get_product_id_by_sku( $sku );
	$product = $id ? wc_get_product( $id ) : null;
	if ( ! $row || ! $product || ! $product->is_type( 'variable' ) ) {
		return "{$sku}: not found";
	}
	if ( 'publish' === $product->get_status() ) {
		return "{$sku}: published, left alone";
	}
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	$ids = array();
	foreach ( (array) $row['images'] as $rel ) {
		$src = get_template_directory() . '/' . $rel;
		if ( ! is_readable( $src ) ) {
			continue;
		}
		$tmp = wp_tempnam( basename( $src ) );
		copy( $src, $tmp );
		$att = media_handle_sideload( array( 'name' => basename( $src ), 'tmp_name' => $tmp ), $product->get_id(), $product->get_name() . ' — draft mockup (AI-rendered)' );
		if ( is_wp_error( $att ) ) {
			wp_delete_file( $tmp );
			continue;
		}
		update_post_meta( $att, '_wp_attachment_image_alt', $product->get_name() . ' — AI-rendered draft mockup, not a photo of manufactured stock' );
		$ids[] = (int) $att;
	}
	$new = count( $ids );
	$old = array_filter( array_merge( array( (int) $product->get_image_id() ), array_map( 'intval', $product->get_gallery_image_ids() ) ) );
	if ( $ids ) {
		$product->set_image_id( array_shift( $ids ) );
		$product->set_gallery_image_ids( $ids );
		$product->save();
	}
	$names   = wp_list_pluck( $row['colors'], 'name' );
	$removed = 0;
	foreach ( $product->get_children() as $vid ) {
		$v = wc_get_product( $vid );
		if ( $v && ! in_array( (string) $v->get_attribute( 'colour' ), $names, true ) ) {
			$v->delete( true );
			++$removed;
		}
	}
	WC_Product_Variable::sync( $product->get_id() );
	BC_Audit_Log::record( 'catalog.product_refreshed', 'product', $product->get_id(), array( 'sku' => $sku, 'images' => $new, 'old_images' => $old, 'variations_removed' => $removed ) );
	return sprintf( '%s refreshed (new images, %d old-colour variations removed, old images %s kept in media)', $sku, $removed, implode( ',', $old ) );
}

/** Writes the result into this plugin's description, so it shows in the plugin list. */
function bc_catalog_sync_report( string $line ): void {
	$self = __FILE__;
	$src  = (string) file_get_contents( $self ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	$desc = 'Sync ran ' . gmdate( 'Y-m-d H:i' ) . ' UTC: ' . $line . '. Deactivate and delete this plugin.';
	$src  = preg_replace( '/^ \* Description: .*$/m', ' * Description: ' . str_replace( array( '*/', "\n" ), '', $desc ), $src, 1 );
	file_put_contents( $self, $src ); // phpcs:ignore WordPress.WP.AlternativeFunctions
}
