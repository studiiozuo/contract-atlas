<?php
/**
 * WooCommerce integration. Everything here is inert unless WooCommerce is active.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'after_setup_theme',
	static function (): void {
		if ( ! class_exists( 'WooCommerce' ) ) {
			return;
		}
		add_theme_support( 'woocommerce' );
		add_theme_support( 'wc-product-gallery-zoom' );
		add_theme_support( 'wc-product-gallery-lightbox' );
		add_theme_support( 'wc-product-gallery-slider' );
	},
	20
);

/**
 * Expedition id stored on a WooCommerce product (CONTRACT: meta _roh_expedition_id).
 *
 * @param int $product_id Product id.
 */
function roh_theme_product_expedition_id( int $product_id ): string {
	return (string) get_post_meta( $product_id, '_roh_expedition_id', true );
}

/**
 * Cart item count (0 when WooCommerce is inactive).
 */
function roh_theme_cart_count(): int {
	if ( ! class_exists( 'WooCommerce' ) || ! function_exists( 'WC' ) || null === WC()->cart ) {
		return 0;
	}
	return (int) WC()->cart->get_cart_contents_count();
}
