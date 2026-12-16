<?php
/**
 * PER7ECTION District theme.
 * The front end is the self-contained app in /app (vanilla ES modules + Three.js + GSAP, all self-hosted).
 * This file wires it into WordPress: assets, per-route titles/meta, and lean output (no emoji/block CSS).
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'P7_VER', '1.0.0' );

add_action(
	'after_setup_theme',
	function () {
		add_theme_support( 'title-tag' );
		add_theme_support( 'html5', array( 'script', 'style' ) );
	}
);

/** Lean head: the app doesn't use block styles, emoji polyfills or oEmbed discovery. */
add_action(
	'wp_enqueue_scripts',
	function () {
		wp_dequeue_style( 'wp-block-library' );
		wp_dequeue_style( 'global-styles' );
		wp_dequeue_style( 'classic-theme-styles' );
		wp_enqueue_style( 'p7', p7_asset( 'css/p7.css' ), array(), P7_VER );
	},
	20
);
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );
remove_action( 'wp_head', 'wp_oembed_add_discovery_links' );

function p7_asset( $path ) {
	return get_template_directory_uri() . '/app/' . ltrim( $path, '/' );
}
function p7_url( $path = '/' ) {
	return home_url( $path );
}
function p7_base_path() {
	$p = wp_parse_url( home_url( '/' ), PHP_URL_PATH );
	return untrailingslashit( $p ? $p : '' );
}

/** Catalog: live from the bridge plugin, else the build-time snapshot shipped in the theme. */
function p7_catalog() {
	static $cat = null;
	if ( null !== $cat ) {
		return $cat;
	}
	if ( function_exists( 'p7_bridge_catalog' ) ) {
		$cat = p7_bridge_catalog();
		if ( ! empty( $cat['products'] ) ) {
			return $cat;
		}
	}
	$snap = json_decode( (string) file_get_contents( get_template_directory() . '/app/assets/catalog.json' ), true );
	$cat  = array( 'products' => array(), 'collections' => $snap['collections'] ?? array(), 'snapshot' => true );
	foreach ( (array) ( $snap['products'] ?? array() ) as $p ) {
		$cat['products'][] = array(
			'id'        => $p['id'],
			'handle'    => $p['handle'],
			'title'     => $p['title'],
			'body_html' => esc_html( $p['description'] ),
			'variants'  => $p['variants'],
			'images'    => array(),
		);
	}
	return $cat;
}
/** False when the theme was built WebP-only (tools/build-wp.mjs --no-avif). */
function p7_has_avif() {
	return file_exists( get_template_directory() . '/app/assets/renders/storefront-960.avif' );
}
function p7_shop() {
	return function_exists( 'p7_bridge_shop' ) ? p7_bridge_shop() : 'https://www.per7ection.us';
}
function p7_find( $handle ) {
	foreach ( p7_catalog()['products'] as $p ) {
		if ( $p['handle'] === $handle ) {
			return $p;
		}
	}
	return null;
}
function p7_money( $n ) {
	return '$' . number_format( (float) $n, 2 );
}
function p7_route() {
	$r = get_query_var( 'p7_route' );
	if ( ! $r && ( is_front_page() || is_home() ) ) {
		return 'home';
	}
	return $r ? $r : '404';
}

/** Per-route document titles + descriptions for search and sharing. */
add_filter(
	'pre_get_document_title',
	function ( $title ) {
		$r = p7_route();
		$h = get_query_var( 'p7_handle' );
		if ( 'products' === $r && ( $p = p7_find( $h ) ) ) {
			return $p['title'] . ' — PER7ECTION';
		}
		if ( 'collections' === $r ) {
			foreach ( p7_catalog()['collections'] as $c ) {
				if ( $c['handle'] === $h ) {
					return wp_strip_all_tags( $c['title'] ) . ' — PER7ECTION';
				}
			}
			if ( 'all' === $h ) {
				return 'Shop everything — PER7ECTION';
			}
		}
		$map = array( 'home' => 'PER7ECTION — Our Lifestyles Are Per7ect · Los Angeles', 'showroom' => 'Showroom — PER7ECTION', 'about' => 'About — PER7ECTION', 'contact' => 'Contact — PER7ECTION', 'shipping' => 'Shipping — PER7ECTION', 'returns' => 'Refund policy — PER7ECTION' );
		return $map[ $r ] ?? 'Not found — PER7ECTION';
	}
);

add_action(
	'wp_head',
	function () {
		$r    = p7_route();
		$desc = 'PER7ECTION — Los Angeles streetwear, est. 2024. Shop the V2 sweatsuit sets in Black and Pink and the Signature Nylon pieces. Free U.S. shipping.';
		$img  = p7_asset( 'assets/renders/storefront-1600.webp' );
		if ( 'products' === $r && ( $p = p7_find( get_query_var( 'p7_handle' ) ) ) ) {
			$desc = wp_trim_words( wp_strip_all_tags( $p['body_html'] ), 30 );
			if ( ! empty( $p['images'][0]['src'] ) ) {
				$img = $p['images'][0]['src'];
			}
		}
		printf( "<meta name=\"description\" content=\"%s\">\n<meta property=\"og:title\" content=\"%s\">\n<meta property=\"og:description\" content=\"%s\">\n<meta property=\"og:image\" content=\"%s\">\n<meta name=\"theme-color\" content=\"#0b0b0c\">\n", esc_attr( $desc ), esc_attr( wp_get_document_title() ), esc_attr( $desc ), esc_url( $img ) );
		printf( "<link rel=\"preload\" href=\"%s\" as=\"font\" type=\"font/woff2\" crossorigin>\n<link rel=\"preload\" href=\"%s\" as=\"font\" type=\"font/woff2\" crossorigin>\n", esc_url( p7_asset( 'fonts/archivo-black.woff2' ) ), esc_url( p7_asset( 'fonts/space-grotesk.woff2' ) ) );
		if ( 'home' === $r ) {
			printf( "<link rel=\"preload\" as=\"image\" href=\"%s\" imagesrcset=\"%s 960w, %s 1600w\" imagesizes=\"100vw\" fetchpriority=\"high\">\n", esc_url( p7_asset( 'assets/renders/storefront-1600.webp' ) ), esc_url( p7_asset( 'assets/renders/storefront-960.webp' ) ), esc_url( p7_asset( 'assets/renders/storefront-1600.webp' ) ) );
		}
	},
	1
);

/** Config + live catalog for the app; importmap for Three.js; the module entry. */
add_action(
	'wp_head',
	function () {
		$cfg = array(
			'routing'    => 'path',
			'base'       => p7_base_path(),
			'assetBase'  => trailingslashit( get_template_directory_uri() ) . 'app/',
			'shopDomain' => p7_shop(),
			'avif'       => p7_has_avif(),
			'live'       => array( 'products' => p7_catalog()['products'] ),
		);
		echo '<script type="importmap">' . wp_json_encode( array( 'imports' => array( 'three' => p7_asset( 'vendor/three.module.min.js' ) ) ) ) . "</script>\n";
		echo '<script>window.P7_CONFIG=' . wp_json_encode( $cfg, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ) . ";</script>\n";
	},
	2
);
add_action(
	'wp_footer',
	function () {
		// No ?ver here: views import '../main.js', and ES modules are keyed by exact URL - a query
		// string would load a second copy of the app. JS/CSS are served with revalidation instead.
		printf( "<script type=\"module\" src=\"%s\"></script>\n", esc_url( p7_asset( 'js/main.js' ) ) );
		// Flatten the module waterfall: shared modules + the current route's view.
		$view = array( 'home' => 'home', 'collections' => 'collection', 'products' => 'product', 'showroom' => 'showroom' );
		$r    = p7_route();
		$mods = array( 'store.js', 'ui.js', 'three/capability.js', 'views/components.js', 'views/' . ( isset( $view[ $r ] ) ? $view[ $r ] : 'page' ) . '.js' );
		foreach ( $mods as $m ) {
			printf( "<link rel=\"modulepreload\" href=\"%s\">\n", esc_url( p7_asset( 'js/' . $m ) ) );
		}
		foreach ( array( 'catalog.json', 'pages.json' ) as $j ) {
			printf( "<link rel=\"preload\" href=\"%s\" as=\"fetch\" crossorigin>\n", esc_url( p7_asset( 'assets/' . $j ) ) );
		}
		// Product pages: make the first gallery photo (the LCP element) discoverable from the HTML.
		if ( 'products' === $r ) {
			$snap = json_decode( (string) file_get_contents( get_template_directory() . '/app/assets/catalog.json' ), true );
			foreach ( (array) ( $snap['products'] ?? array() ) as $sp ) {
				if ( $sp['handle'] !== get_query_var( 'p7_handle' ) ) {
					continue;
				}
				foreach ( $sp['images'] as $im ) {
					if ( ! empty( $im['duplicate_of'] ) || 'sizechart' === ( $im['kind'] ?? '' ) ) {
						continue;
					}
					$set = array();
					$fmt = p7_has_avif() ? 'avif' : 'webp';
					foreach ( $im[ $fmt ] as $w => $path ) {
						$set[] = esc_url( p7_asset( $path ) ) . ' ' . min( (int) $w, (int) $im['w'] ) . 'w';
					}
					printf( "<link rel=\"preload\" as=\"image\" type=\"image/%s\" imagesrcset=\"%s\" imagesizes=\"(min-width: 1000px) 55vw, 100vw\" fetchpriority=\"high\">\n", esc_attr( $fmt ), esc_attr( implode( ', ', $set ) ) );
					break;
				}
				break;
			}
		}
	},
	100
);

/** Every front-end request renders the app shell (WordPress admin & REST are untouched). */
add_filter(
	'template_include',
	function ( $tpl ) {
		if ( is_admin() || is_feed() || is_robots() ) {
			return $tpl;
		}
		if ( '404' === p7_route() && ! get_query_var( 'p7_route' ) && ! is_front_page() ) {
			status_header( 404 );
		}
		return get_template_directory() . '/index.php';
	}
);
