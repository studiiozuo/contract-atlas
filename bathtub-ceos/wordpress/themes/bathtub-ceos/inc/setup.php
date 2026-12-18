<?php
/**
 * Theme supports, WooCommerce integration and cleanup.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'after_setup_theme',
	static function () {
		load_theme_textdomain( 'bathtub-ceos', BC_THEME_DIR . '/languages' );
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
		add_theme_support( 'responsive-embeds' );
		add_theme_support( 'woocommerce', array( 'product_grid' => array( 'default_columns' => 4 ) ) );
		register_nav_menus( array( 'primary' => __( 'Primary (reserved — header links are built in)', 'bathtub-ceos' ) ) );
	}
);

// The storefront uses its own product cards, gallery and drawers.
add_filter( 'woocommerce_enqueue_styles', '__return_empty_array' );
add_action(
	'wp_enqueue_scripts',
	static function () {
		if ( ! is_admin() ) {
			wp_dequeue_style( 'wc-blocks-style' );
			wp_dequeue_style( 'global-styles' );
			wp_dequeue_style( 'classic-theme-styles' );
		}
	},
	100
);

/**
 * Drafts and preview sessions must never be indexed.
 */
add_filter(
	'wp_robots',
	static function ( $robots ) {
		if ( bc_viewer_in_preview() ) {
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
		}
		return $robots;
	}
);
