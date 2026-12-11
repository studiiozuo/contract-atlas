<?php
/**
 * ROH Heritage theme bootstrap.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

define( 'ROH_THEME_VERSION', '0.1.0' );

require_once __DIR__ . '/inc/fixtures.php';
require_once __DIR__ . '/inc/data.php';
require_once __DIR__ . '/inc/template-tags.php';
require_once __DIR__ . '/inc/routes.php';
require_once __DIR__ . '/inc/customizer.php';
require_once __DIR__ . '/inc/woocommerce.php';

/**
 * Asset version from file mtime (cache-busts during development).
 *
 * @param string $rel Relative theme path.
 */
function roh_theme_asset_ver( string $rel ): string {
	$path = get_theme_file_path( $rel );
	return file_exists( $path ) ? ROH_THEME_VERSION . '.' . filemtime( $path ) : ROH_THEME_VERSION;
}

add_action(
	'after_setup_theme',
	static function (): void {
		load_theme_textdomain( 'roh-heritage', get_template_directory() . '/languages' );
		add_theme_support( 'wp-block-styles' );
		add_theme_support( 'editor-styles' );
		add_theme_support( 'responsive-embeds' );
		add_theme_support( 'html5', array( 'search-form', 'comment-form', 'comment-list', 'gallery', 'caption', 'style', 'script' ) );
		add_theme_support( 'post-thumbnails' );
		add_editor_style( 'assets/css/roh.css' );
		register_nav_menus(
			array(
				'primary' => __( 'Primary navigation (optional override)', 'roh-heritage' ),
				'footer'  => __( 'Footer policies (optional override)', 'roh-heritage' ),
			)
		);
	}
);

add_action(
	'init',
	static function (): void {
		$js = array(
			'roh-theme-nav'      => array( 'assets/js/nav.js', array() ),
			'roh-theme-hero'     => array( 'assets/js/hero.js', array() ),
			'roh-theme-signup'   => array( 'assets/js/signup.js', array() ),
			'roh-theme-garments' => array( 'assets/js/garments.js', array() ),
			'roh-theme-smooth'   => array( 'assets/js/smooth.js', array( 'lenis' ) ),
		);
		// Lenis smooth scrolling (MIT, vendored) — skipped by smooth.js under prefers-reduced-motion.
		wp_register_script( 'lenis', get_theme_file_uri( 'assets/vendor/lenis/lenis.min.js' ), array(), '1.1.18', array( 'strategy' => 'defer', 'in_footer' => true ) );
		wp_register_style( 'lenis', get_theme_file_uri( 'assets/vendor/lenis/lenis.css' ), array(), '1.1.18' );
		// Season 3D journey: an ES module that lazy-imports the vendored three.js (MIT) by relative URL.
		if ( function_exists( 'wp_register_script_module' ) ) {
			wp_register_script_module( 'roh-theme-season', get_theme_file_uri( 'assets/js/season.js' ), array(), roh_theme_asset_ver( 'assets/js/season.js' ) );
		}
		foreach ( $js as $handle => $def ) {
			wp_register_script( $handle, get_theme_file_uri( $def[0] ), $def[1], roh_theme_asset_ver( $def[0] ), array( 'strategy' => 'defer', 'in_footer' => true ) );
		}
		// MapLibre GL JS is vendored (BSD-3-Clause) and only enqueued by the expedition-map block.
		wp_register_script( 'maplibre-gl', get_theme_file_uri( 'assets/vendor/maplibre/maplibre-gl.js' ), array(), '4.7.1', array( 'strategy' => 'defer', 'in_footer' => true ) );
		wp_register_style( 'maplibre-gl', get_theme_file_uri( 'assets/vendor/maplibre/maplibre-gl.css' ), array(), '4.7.1' );
		wp_register_script( 'roh-theme-map', get_theme_file_uri( 'assets/js/map.js' ), array( 'maplibre-gl' ), roh_theme_asset_ver( 'assets/js/map.js' ), array( 'strategy' => 'defer', 'in_footer' => true ) );

		foreach ( glob( __DIR__ . '/blocks/*/block.json' ) ?: array() as $block_json ) {
			register_block_type( dirname( $block_json ) );
		}

		register_block_pattern_category( 'roh', array( 'label' => __( 'ROH — Relics of Humanity', 'roh-heritage' ) ) );
	}
);

add_action(
	'wp_enqueue_scripts',
	static function (): void {
		wp_enqueue_style( 'lenis' );
		wp_enqueue_style( 'roh-heritage', get_theme_file_uri( 'assets/css/roh.css' ), array( 'lenis' ), roh_theme_asset_ver( 'assets/css/roh.css' ) );
		wp_enqueue_script( 'roh-theme-nav' );
		wp_enqueue_script( 'roh-theme-smooth' );
		wp_enqueue_script( 'roh-theme-garments' );
	}
);

// The theme renders its own server-side skip link (see blocks/site-nav), so the
// JS-injected core skip link is removed to avoid two competing links.
remove_action( 'wp_enqueue_scripts', 'wp_enqueue_block_template_skip_link' );
remove_action( 'wp_footer', 'the_block_template_skip_link' );

// Flag JS support before first paint so the mobile menu does not flash open.
add_action(
	'wp_head',
	static function (): void {
		wp_print_inline_script_tag( "document.documentElement.classList.add('roh-js');" );
	},
	1
);

// Preload the two above-the-fold font files.
add_action(
	'wp_head',
	static function (): void {
		foreach ( array( 'fraunces-latin-900-normal.woff2', 'oswald-latin-500-normal.woff2' ) as $font ) {
			printf( '<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>' . "\n", esc_url( get_theme_file_uri( 'assets/fonts/' . $font ) ) );
		}
	},
	2
);

// Lazy-load images rendered in post content and blocks by default (core already does this for most images).
add_filter( 'wp_lazy_loading_enabled', '__return_true' );
