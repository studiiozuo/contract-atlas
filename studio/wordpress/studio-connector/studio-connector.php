<?php
/**
 * Plugin Name: Studio Connector
 * Description: Connects the public website to the Studio Command Center: live package pricing, the "Request a Free Creative Concept" form, project tracking, and approved-discount coupons for WooCommerce checkout.
 * Version: 1.0.0
 * Requires at least: 6.4
 * Requires PHP: 8.0
 * License: GPL-2.0-or-later
 * Text Domain: studio-connector
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'STUDIO_CONNECTOR_VERSION', '1.0.0' );

require_once __DIR__ . '/includes/class-studio-api.php';
require_once __DIR__ . '/includes/settings.php';
require_once __DIR__ . '/includes/shortcodes.php';

add_action( 'wp_enqueue_scripts', function () {
	wp_register_style( 'studio-connector', plugins_url( 'assets/studio.css', __FILE__ ), array(), STUDIO_CONNECTOR_VERSION );
} );

/**
 * Apply a founder-approved, single-use discount coupon passed from a proposal link
 * (?studio_coupon=CODE). WooCommerce validates the coupon (usage limit, products, expiry).
 */
add_action( 'template_redirect', function () {
	if ( empty( $_GET['studio_coupon'] ) || ! function_exists( 'WC' ) || ! WC()->cart ) {
		return;
	}
	$code = wc_format_coupon_code( sanitize_text_field( wp_unslash( $_GET['studio_coupon'] ) ) );
	if ( $code && ! WC()->cart->has_discount( $code ) ) {
		WC()->cart->apply_coupon( $code );
	}
}, 20 );
