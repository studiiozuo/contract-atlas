<?php
/**
 * WooCommerce → front-end bridge.
 *
 * Prints window.BC_WP with the products this viewer may see, in the same
 * shape as the preview's data.js, plus page URLs and commerce state. Only the
 * fields the storefront renders are exposed.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;

/**
 * Catalogue rows for the current viewer.
 *
 * @return array<int, array<string, mixed>>
 */
function bc_catalog_rows(): array {
	if ( ! function_exists( 'bc_core_catalog_rows' ) ) {
		return array(); // Without the core plugin, never expose anything.
	}
	return bc_core_catalog_rows();
}

/**
 * Data printed before data.js.
 */
function bc_bridge_payload(): array {
	return array(
		'products' => bc_catalog_rows(),
		'urls'     => array(
			'home'   => bc_url( 'home' ),
			'shop'   => bc_url( 'shop' ),
			'studio' => bc_url( 'studio' ),
			'tools'  => bc_url( 'tools' ),
		),
		'assets'   => BC_THEME_URI . '/assets/',
		'commerce' => array(
			// The bag stays a local preview until the founder enables ordering.
			'ordering' => function_exists( 'bc_core_ordering_enabled' ) && bc_core_ordering_enabled(),
		),
		'preview'  => bc_viewer_in_preview(),
		// Founder-only agents (Radar's Scout) appear on the Agent Floor for administrators only.
		'founder'  => current_user_can( 'manage_options' ),
		// Season 1 player: REST list + nonce so a signed-in buyer's purchase is recognised.
		'episodes' => function_exists( 'bc_core_episodes_api' ) ? array( 'api' => bc_core_episodes_api(), 'nonce' => wp_create_nonce( 'wp_rest' ) ) : null,
	);
}
