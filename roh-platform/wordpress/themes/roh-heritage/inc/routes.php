<?php
/**
 * Fallback routes. When WordPress resolves a request to 404 and the path is one
 * the theme can render from data (expeditions, films, relics, shop without
 * WooCommerce, and the three landing pages), serve the matching block template
 * with HTTP 200 instead. Real posts/pages/CPT archives always take precedence:
 * this only runs after WordPress has already decided the request is a 404.
 *
 * No rewrite rules are added, so nothing needs flushing.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

/**
 * Current fallback route (empty array when not on one).
 *
 * @return array<string,mixed>
 */
function roh_theme_route(): array {
	return is_array( $GLOBALS['roh_theme_route'] ?? null ) ? $GLOBALS['roh_theme_route'] : array();
}

/**
 * Match a request path to a fallback route.
 *
 * @param string $path Request path without slashes.
 * @return array<string,mixed>|null
 */
function roh_theme_match_route( string $path ): ?array {
	$parts = '' === $path ? array() : explode( '/', $path );
	$base  = $parts[0] ?? '';
	$slug  = isset( $parts[1] ) ? sanitize_title( rawurldecode( $parts[1] ) ) : '';
	if ( count( $parts ) > 2 ) {
		return null;
	}
	$pages = array(
		'expedition-map' => __( 'World Expedition Map', 'roh-heritage' ),
		'passport'       => __( 'Expedition Passport', 'roh-heritage' ),
		'mission'        => __( 'Our Mission', 'roh-heritage' ),
	);
	if ( isset( $pages[ $base ] ) && '' === $slug ) {
		return array( 'template' => 'page-' . $base, 'title' => $pages[ $base ] );
	}

	switch ( $base ) {
		case 'expeditions':
			if ( '' === $slug ) {
				return array( 'template' => 'archive-roh_expedition', 'title' => __( 'Expeditions', 'roh-heritage' ) );
			}
			$e = roh_theme_expedition_by_slug( $slug );
			return $e ? array( 'template' => 'single-roh_expedition', 'title' => $e['title'], 'expedition_id' => $e['id'] ) : null;

		case 'films':
			if ( '' === $slug ) {
				return array( 'template' => 'archive-roh_episode', 'title' => __( 'Films', 'roh-heritage' ) );
			}
			foreach ( roh_theme_episodes() as $ep ) {
				if ( $ep['slug'] === $slug ) {
					return array( 'template' => 'single-roh_episode', 'title' => $ep['title'], 'episode' => $ep['slug'], 'expedition_id' => $ep['expedition_id'] );
				}
			}
			return null;

		case 'relics':
		case 'relic-archive':
			if ( '' === $slug ) {
				return array( 'template' => 'archive-roh_relic', 'title' => __( 'The Relic Archive', 'roh-heritage' ) );
			}
			foreach ( roh_theme_relics() as $r ) {
				if ( $r['slug'] === $slug ) {
					return array( 'template' => 'single-roh_relic', 'title' => $r['name'], 'relic' => $r['slug'], 'expedition_id' => $r['expedition_id'] );
				}
			}
			return null;
	}

	if ( class_exists( 'WooCommerce' ) ) {
		return null;
	}
	if ( 'shop' === $base && '' === $slug ) {
		return array( 'template' => 'archive-product', 'title' => __( 'Shop', 'roh-heritage' ) );
	}
	if ( 'product-category' === $base && '' !== $slug ) {
		$cats = roh_theme_product_categories();
		return isset( $cats[ $slug ] ) ? array( 'template' => 'taxonomy-product_cat', 'title' => $cats[ $slug ], 'product_cat' => $slug ) : null;
	}
	if ( 'product' === $base && '' !== $slug ) {
		foreach ( roh_theme_fixture_products() as $p ) {
			if ( $p['slug'] === $slug ) {
				return array( 'template' => 'single-product', 'title' => $p['name'], 'product' => $p['slug'], 'expedition_id' => (string) $p['expedition_id'] );
			}
		}
	}
	return null;
}

add_action(
	'wp',
	static function ( WP $wp ): void {
		if ( ! is_404() || is_admin() ) {
			return;
		}
		$route = roh_theme_match_route( trim( (string) $wp->request, '/' ) );
		if ( ! $route ) {
			return;
		}
		global $wp_query;
		$wp_query->is_404           = false;
		$GLOBALS['roh_theme_route'] = $route;
		status_header( 200 );
	}
);

add_filter(
	'template_include',
	static function ( string $template ): string {
		$route = roh_theme_route();
		if ( empty( $route['template'] ) || ! function_exists( 'locate_block_template' ) ) {
			return $template;
		}
		$found = locate_block_template( '', 'index', array( $route['template'], 'index' ) );
		return $found ? $found : $template;
	},
	20
);

add_filter(
	'document_title_parts',
	static function ( array $parts ): array {
		$route = roh_theme_route();
		if ( ! empty( $route['title'] ) ) {
			$parts['title'] = wp_strip_all_tags( (string) $route['title'] );
		}
		return $parts;
	}
);

add_filter(
	'body_class',
	static function ( array $classes ): array {
		$route = roh_theme_route();
		if ( ! empty( $route['template'] ) ) {
			$classes   = array_diff( $classes, array( 'error404' ) );
			$classes[] = 'roh-route-' . sanitize_html_class( (string) $route['template'] );
		}
		return $classes;
	}
);
