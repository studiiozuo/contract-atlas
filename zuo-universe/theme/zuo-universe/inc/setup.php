<?php
/**
 * Theme setup, assets and front-end configuration.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'after_setup_theme',
	static function () {
		load_theme_textdomain( 'zuo-universe', ZUO_DIR . '/languages' );
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script', 'navigation-widgets' ) );
		add_theme_support( 'responsive-embeds' );
		add_theme_support( 'automatic-feed-links' );
		add_theme_support( 'custom-logo' );
		add_image_size( 'zuo-card', 960, 600, true );
		add_image_size( 'zuo-wide', 1920, 1080, true );
		register_nav_menus(
			array(
				'primary' => __( 'Primary navigation', 'zuo-universe' ),
				'footer'  => __( 'Footer navigation', 'zuo-universe' ),
			)
		);
	}
);

/** Styles and scripts. */
add_action(
	'wp_enqueue_scripts',
	static function () {
		$css = ZUO_DIR . '/assets/css/main.css';
		wp_enqueue_style( 'zuo-main', ZUO_URI . '/assets/css/main.css', array(), (string) filemtime( $css ) );
		$accent = zuo_opt( 'accent_color' );
		wp_add_inline_style( 'zuo-main', ':root{--zuo-accent:' . esc_attr( $accent ) . ';}' );
		wp_dequeue_style( 'wp-block-library' );
		wp_dequeue_style( 'global-styles' );
		wp_dequeue_style( 'classic-theme-styles' );
		zuo_vite_enqueue();
	},
	20
);

/** Preload fonts, swap no-js class before paint. */
add_action(
	'wp_head',
	static function () {
		foreach ( array( 'unbounded-latin', 'manrope-latin' ) as $font ) {
			printf( '<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>' . "\n", esc_url( ZUO_URI . '/assets/fonts/' . $font . '.woff2' ) );
		}
		echo "<script>document.documentElement.classList.replace('no-js','js');</script>\n";
		echo '<meta name="theme-color" content="#050608">' . "\n";
	},
	1
);

/** Body classes for environment pages. */
add_filter(
	'body_class',
	static function ( array $classes ) {
		$env = zuo_current_environment();
		if ( $env ) {
			$classes[] = 'zuo-env';
			$classes[] = 'zuo-env--' . sanitize_html_class( $env );
		}
		return $classes;
	}
);

/** Remove emoji scripts: they add weight and nothing to this design. */
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );

/** Basic security headers for front-end responses. */
add_action(
	'send_headers',
	static function () {
		if ( is_admin() ) {
			return;
		}
		header( 'X-Content-Type-Options: nosniff' );
		header( 'Referrer-Policy: strict-origin-when-cross-origin' );
		header( 'Permissions-Policy: camera=(), microphone=(), geolocation=()' );
		header( 'X-Frame-Options: SAMEORIGIN' );
	}
);
