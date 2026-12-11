<?php
/**
 * Data access layer. Every read goes through here so templates never call the
 * engine directly. Uses the roh-expedition-engine public API (docs/CONTRACT.md)
 * when present, otherwise the fixture fallback in inc/fixtures.php.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

/**
 * Whether the engine API is available.
 */
function roh_theme_engine_active(): bool {
	return function_exists( 'roh_get_expeditions' ) && function_exists( 'roh_get_funding_summary' );
}

/**
 * True when figures shown are not real transactions.
 */
function roh_theme_is_demo(): bool {
	if ( ! roh_theme_engine_active() ) {
		return true;
	}
	return function_exists( 'roh_is_demo_mode' ) ? (bool) roh_is_demo_mode() : false;
}

/**
 * Format integer minor units.
 *
 * @param int    $minor    Amount in minor units.
 * @param string $currency ISO-4217.
 */
function roh_theme_money( int $minor, string $currency = 'USD' ): string {
	if ( function_exists( 'roh_format_money' ) ) {
		return (string) roh_format_money( $minor, $currency );
	}
	$symbol = 'USD' === strtoupper( $currency ) ? '$' : strtoupper( $currency ) . ' ';
	$major  = $minor / 100;
	$dec    = ( 0 === $minor % 100 ) ? 0 : 2;
	return ( $minor < 0 ? '-' : '' ) . $symbol . number_format_i18n( abs( $major ), $dec );
}

/**
 * Expeditions list.
 *
 * @param array<string,mixed> $args Args; 'status' filter.
 * @return array<int,array<string,mixed>>
 */
function roh_theme_expeditions( array $args = array() ): array {
	static $cache = array();
	$key = md5( (string) wp_json_encode( $args ) );
	if ( isset( $cache[ $key ] ) ) {
		return $cache[ $key ];
	}
	$rows = array();
	if ( roh_theme_engine_active() ) {
		$rows = (array) roh_get_expeditions( $args );
	}
	if ( empty( $rows ) && ! roh_theme_engine_active() ) {
		$rows = roh_theme_fixture_expeditions( $args );
	}
	$rows = array_values( array_filter( array_map( 'roh_theme_normalise_expedition', $rows ) ) );
	usort( $rows, static fn( $a, $b ) => strcmp( $a['id'], $b['id'] ) );
	$cache[ $key ] = apply_filters( 'roh_theme_expeditions', $rows, $args );
	return $cache[ $key ];
}

/**
 * Fill in any missing keys so templates can rely on the contract shape.
 *
 * @param mixed $e Expedition.
 * @return array<string,mixed>|null
 */
function roh_theme_normalise_expedition( $e ): ?array {
	if ( ! is_array( $e ) || empty( $e['id'] ) ) {
		return null;
	}
	$defaults = array(
		'post_id' => 0, 'slug' => '', 'number' => (string) $e['id'], 'title' => '', 'original_apparel_title' => null, 'season' => null,
		'country' => '', 'continent' => '', 'region_label' => '', 'lat' => 0.0, 'lng' => 0.0, 'location_status' => 'provisional',
		'craft_category' => '', 'status' => 'research', 'palette' => array(), 'documentary_premise' => '', 'heritage_overview' => '',
		'potential_products' => array(), 'sourcing_plan' => '', 'risk_level' => 'standard', 'risk_notes' => '',
		'travel_authorized' => false, 'documentary_available' => false, 'episode_id' => null, 'collection_slug' => '',
		'allocation_pct' => 7000, 'budget_target' => 0, 'currency' => 'USD', 'url' => '',
	);
	$e = array_merge( $defaults, $e );
	$e['id'] = (string) $e['id'];
	if ( '' === (string) $e['url'] ) {
		$e['url'] = roh_theme_expedition_url( (string) $e['slug'] );
	}
	if ( '' === (string) $e['collection_slug'] ) {
		$e['collection_slug'] = (string) $e['slug'];
	}
	$e['palette'] = array_values( array_filter( (array) $e['palette'], static fn( $c ) => is_string( $c ) && preg_match( '/^#[0-9a-fA-F]{3,8}$/', $c ) ) );
	return $e;
}

/**
 * One expedition by id.
 *
 * @param string $id Expedition id ("001").
 * @return array<string,mixed>|null
 */
function roh_theme_expedition( string $id ): ?array {
	if ( '' === $id ) {
		return null;
	}
	if ( roh_theme_engine_active() && function_exists( 'roh_get_expedition' ) ) {
		$e = roh_get_expedition( $id );
		if ( is_array( $e ) ) {
			return roh_theme_normalise_expedition( $e );
		}
	}
	foreach ( roh_theme_expeditions() as $e ) {
		if ( $e['id'] === $id ) {
			return $e;
		}
	}
	return null;
}

/**
 * Find expedition by slug.
 *
 * @param string $slug Slug.
 * @return array<string,mixed>|null
 */
function roh_theme_expedition_by_slug( string $slug ): ?array {
	foreach ( roh_theme_expeditions() as $e ) {
		if ( $e['slug'] === $slug || $e['collection_slug'] === $slug ) {
			return $e;
		}
	}
	return null;
}

/**
 * Funding summary (public-safe).
 *
 * @param string $id Expedition id.
 * @return array<string,mixed>
 */
function roh_theme_funding( string $id ): array {
	$f = array();
	if ( roh_theme_engine_active() ) {
		$f = (array) roh_get_funding_summary( $id );
	}
	if ( empty( $f ) ) {
		$f = roh_theme_fixture_funding( $id );
	}
	$f = array_merge(
		array(
			'currency' => 'USD', 'allocated_settled' => 0, 'allocated_pending' => 0, 'allocated_total' => 0,
			'budget_target' => 0, 'progress_pct' => 0, 'supporters_verified' => 0, 'next_milestone' => null, 'is_demo' => roh_theme_is_demo(),
		),
		$f
	);
	foreach ( array( 'allocated_settled', 'allocated_pending', 'allocated_total', 'budget_target', 'supporters_verified' ) as $k ) {
		$f[ $k ] = (int) $f[ $k ];
	}
	$f['progress_pct'] = max( 0, min( 100, (float) $f['progress_pct'] ) );
	$f['is_demo']      = (bool) $f['is_demo'];
	return $f;
}

/**
 * Milestones for an expedition.
 *
 * @param string $id Expedition id.
 * @return array<int,array<string,mixed>>
 */
function roh_theme_milestones( string $id ): array {
	$rows = array();
	if ( function_exists( 'roh_get_milestones' ) ) {
		$rows = (array) roh_get_milestones( $id );
	}
	if ( empty( $rows ) ) {
		$rows = roh_theme_fixture_milestones( $id );
	}
	$out = array();
	foreach ( $rows as $m ) {
		if ( ! is_array( $m ) ) {
			continue;
		}
		$out[] = array(
			'key'       => (string) ( $m['key'] ?? $m['milestone_key'] ?? '' ),
			'label'     => (string) ( $m['label'] ?? '' ),
			'threshold' => (int) ( $m['threshold'] ?? 0 ),
			'unlocks'   => (string) ( $m['unlocks'] ?? $m['description'] ?? '' ),
			'status'    => roh_theme_milestone_status( (string) ( $m['status'] ?? 'locked' ) ),
		);
	}
	return $out;
}

/**
 * Normalise milestone status to one of the seven public states.
 *
 * @param string $status Raw status.
 */
function roh_theme_milestone_status( string $status ): string {
	$s = strtolower( str_replace( array( ' ', '-' ), '_', trim( $status ) ) );
	$allowed = array( 'locked', 'eligible', 'approved', 'in_progress', 'completed', 'delayed', 'paused' );
	return in_array( $s, $allowed, true ) ? $s : 'locked';
}

/**
 * Human label for a milestone status.
 *
 * @param string $status Normalised status.
 */
function roh_theme_milestone_status_label( string $status ): string {
	$labels = array(
		'locked'      => __( 'LOCKED', 'roh-heritage' ),
		'eligible'    => __( 'ELIGIBLE', 'roh-heritage' ),
		'approved'    => __( 'APPROVED', 'roh-heritage' ),
		'in_progress' => __( 'IN PROGRESS', 'roh-heritage' ),
		'completed'   => __( 'COMPLETED', 'roh-heritage' ),
		'delayed'     => __( 'DELAYED', 'roh-heritage' ),
		'paused'      => __( 'PAUSED', 'roh-heritage' ),
	);
	return $labels[ $status ] ?? $labels['locked'];
}

/**
 * Platform stats for the homepage tracker.
 *
 * @return array<string,mixed>
 */
function roh_theme_platform_stats(): array {
	$s = array();
	if ( function_exists( 'roh_get_platform_stats' ) ) {
		$s = (array) roh_get_platform_stats();
	}
	if ( empty( $s ) ) {
		$s = roh_theme_fixture_platform_stats();
	}
	return array_merge( roh_theme_fixture_platform_stats(), array( 'is_demo' => roh_theme_is_demo() ), $s );
}

/**
 * Expedition status label.
 *
 * @param string $status Status key.
 */
function roh_theme_status_label( string $status ): string {
	$labels = array(
		'research'   => __( 'In research', 'roh-heritage' ),
		'upcoming'   => __( 'Upcoming', 'roh-heritage' ),
		'active'     => __( 'Active — funding', 'roh-heritage' ),
		'production' => __( 'In production', 'roh-heritage' ),
		'completed'  => __( 'Completed', 'roh-heritage' ),
		'paused'     => __( 'Paused', 'roh-heritage' ),
		'cancelled'  => __( 'Cancelled', 'roh-heritage' ),
	);
	return $labels[ $status ] ?? ucfirst( $status );
}

/**
 * Episodes (planned or released). Uses roh_get_episodes() if a plugin provides
 * it, otherwise seed data.
 *
 * @return array<int,array<string,mixed>>
 */
function roh_theme_episodes(): array {
	static $cache = null;
	if ( null !== $cache ) {
		return $cache;
	}
	$rows = function_exists( 'roh_get_episodes' ) ? (array) roh_get_episodes() : array();
	if ( empty( $rows ) ) {
		$rows = roh_theme_seed( 'episodes' )['episodes'] ?? array();
	}
	$out = array();
	foreach ( $rows as $ep ) {
		if ( ! is_array( $ep ) ) {
			continue;
		}
		$slug = (string) ( $ep['slug'] ?? '' );
		if ( '' === $slug && ! empty( $ep['post_id'] ) ) {
			$slug = (string) get_post_field( 'post_name', (int) $ep['post_id'] );
		}
		if ( '' === $slug ) {
			$exp  = roh_theme_expedition( (string) ( $ep['expedition_id'] ?? '' ) );
			$slug = sanitize_title( sprintf( 'episode-%03d-%s', (int) ( $ep['episode_number'] ?? 0 ), $exp['slug'] ?? '' ) );
		}
		$out[] = array(
			'slug'                    => $slug,
			'episode_number'          => (int) ( $ep['episode_number'] ?? 0 ),
			'expedition_id'           => (string) ( $ep['expedition_id'] ?? '' ),
			'title'                   => (string) ( $ep['title'] ?? '' ),
			'production_status'       => (string) ( $ep['production_status'] ?? 'research' ),
			'youtube_video_id'        => $ep['youtube_video_id'] ?? null,
			'trailer_youtube_id'      => $ep['trailer_youtube_id'] ?? null,
			'trailer_is_ai_generated' => $ep['trailer_is_ai_generated'] ?? null,
			'acts'                    => (array) ( $ep['acts'] ?? array() ),
			'notice'                  => (string) ( $ep['notice'] ?? '' ),
			'url'                     => (string) ( $ep['url'] ?? roh_theme_cpt_url( 'roh_episode', $slug, '/films/' ) ),
		);
	}
	usort( $out, static fn( $a, $b ) => $a['episode_number'] <=> $b['episode_number'] );
	$cache = apply_filters( 'roh_theme_episodes', $out );
	return $cache;
}

/**
 * Episode for an expedition.
 *
 * @param string $expedition_id Id.
 * @return array<string,mixed>|null
 */
function roh_theme_episode_for( string $expedition_id ): ?array {
	foreach ( roh_theme_episodes() as $ep ) {
		if ( $ep['expedition_id'] === $expedition_id ) {
			return $ep;
		}
	}
	return null;
}

/**
 * Whether an episode has been released (has a real video id and released status).
 *
 * @param array<string,mixed> $ep Episode.
 */
function roh_theme_episode_released( array $ep ): bool {
	return 'released' === $ep['production_status'] && ! empty( $ep['youtube_video_id'] );
}

/**
 * Relics (planned authentic products).
 *
 * @return array<int,array<string,mixed>>
 */
function roh_theme_relics(): array {
	static $cache = null;
	if ( null !== $cache ) {
		return $cache;
	}
	$rows = function_exists( 'roh_get_relics' ) ? (array) roh_get_relics() : array();
	if ( empty( $rows ) ) {
		$rows = roh_theme_seed( 'relics' )['relics'] ?? array();
	}
	$out = array();
	foreach ( $rows as $r ) {
		if ( ! is_array( $r ) ) {
			continue;
		}
		$slug = (string) ( $r['slug'] ?? '' );
		if ( '' === $slug && ! empty( $r['post_id'] ) ) {
			$slug = (string) get_post_field( 'post_name', (int) $r['post_id'] );
		}
		if ( '' === $slug ) {
			$slug = sanitize_title( ( $r['expedition_id'] ?? '' ) . '-' . ( $r['name'] ?? '' ) );
		}
		$out[] = array_merge(
			array( 'artisan' => null, 'materials' => null, 'technique' => null, 'country' => '', 'artisan_consent' => false ),
			$r,
			array(
				'slug'              => $slug,
				'expedition_id'     => (string) ( $r['expedition_id'] ?? '' ),
				'name'              => (string) ( $r['name'] ?? '' ),
				'provenance_status' => (string) ( $r['provenance_status'] ?? 'not_sourced' ),
				'url'               => (string) ( $r['url'] ?? roh_theme_cpt_url( 'roh_relic', $slug, '/relic-archive/' ) ),
			)
		);
	}
	$cache = apply_filters( 'roh_theme_relics', $out );
	return $cache;
}

/**
 * Whether a relic has verified provenance. Only then may it be presented as available.
 *
 * @param array<string,mixed> $relic Relic.
 */
function roh_theme_relic_verified( array $relic ): bool {
	return 'verified' === ( $relic['provenance_status'] ?? '' );
}

/**
 * Draft apparel products from seed (used only when WooCommerce is absent).
 *
 * @return array<int,array<string,mixed>>
 */
function roh_theme_fixture_products(): array {
	$seed = roh_theme_seed( 'products' );
	$out  = array();
	foreach ( $seed['products'] ?? array() as $p ) {
		$slug  = sanitize_title( (string) $p['parent_sku'] );
		$out[] = array_merge(
			$p,
			array(
				'slug'     => $slug,
				'currency' => $seed['currency'] ?? 'USD',
				'sizes'    => $seed['sizes'] ?? array( 'S', 'M', 'L', 'XL', '2XL', '3XL' ),
				'url'      => home_url( '/product/' . $slug . '/' ),
			)
		);
	}
	return $out;
}

/**
 * Product categories used in navigation.
 *
 * @return array<string,string> slug => label
 */
function roh_theme_product_categories(): array {
	return array(
		't-shirts'               => __( 'T-Shirts', 'roh-heritage' ),
		'hoodies'                => __( 'Hoodies', 'roh-heritage' ),
		'sweatpants'             => __( 'Sweatpants', 'roh-heritage' ),
		'tracksuits'             => __( 'Tracksuits', 'roh-heritage' ),
		'complete-heritage-sets' => __( 'Complete Heritage Sets', 'roh-heritage' ),
	);
}

/**
 * Permalink for a CPT item if the post type and post exist, otherwise a theme fallback route.
 *
 * @param string $post_type Post type.
 * @param string $slug      Slug.
 * @param string $base      Fallback base path.
 */
function roh_theme_cpt_url( string $post_type, string $slug, string $base ): string {
	if ( '' !== $slug && post_type_exists( $post_type ) ) {
		$post = get_page_by_path( $slug, OBJECT, $post_type );
		if ( $post instanceof WP_Post && 'publish' === $post->post_status ) {
			return (string) get_permalink( $post );
		}
	}
	return home_url( trailingslashit( $base . rawurlencode( $slug ) ) );
}

/**
 * Expedition permalink.
 *
 * @param string $slug Slug.
 */
function roh_theme_expedition_url( string $slug ): string {
	return roh_theme_cpt_url( 'roh_expedition', $slug, '/expeditions/' );
}

/**
 * Site URLs for navigation and CTAs.
 *
 * @param string $key Key.
 * @param string $arg Optional argument (category slug, collection slug).
 */
function roh_theme_url( string $key, string $arg = '' ): string {
	$woo = class_exists( 'WooCommerce' );
	switch ( $key ) {
		case 'shop':
			$url = $woo && function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/shop/' );
			return '' !== $arg ? add_query_arg( 'collection', rawurlencode( $arg ), $url ) : $url;
		case 'product_cat':
			if ( $woo ) {
				$term = get_term_by( 'slug', $arg, 'product_cat' );
				if ( $term && ! is_wp_error( $term ) ) {
					$link = get_term_link( $term );
					if ( ! is_wp_error( $link ) ) {
						return $link;
					}
				}
			}
			return home_url( '/product-category/' . rawurlencode( $arg ) . '/' );
		case 'expeditions':
			$link = post_type_exists( 'roh_expedition' ) ? get_post_type_archive_link( 'roh_expedition' ) : false;
			$url  = $link ? $link : home_url( '/expeditions/' );
			return '' !== $arg ? add_query_arg( 'status', rawurlencode( $arg ), $url ) : $url;
		case 'films':
			$link = post_type_exists( 'roh_episode' ) ? get_post_type_archive_link( 'roh_episode' ) : false;
			$url  = $link ? $link : home_url( '/films/' );
			return '' !== $arg ? add_query_arg( 'type', rawurlencode( $arg ), $url ) : $url;
		case 'relics':
			$cpt  = array( 'artisans' => 'roh_artisan', 'encyclopedia' => 'roh_research' );
			if ( isset( $cpt[ $arg ] ) && post_type_exists( $cpt[ $arg ] ) ) {
				$link = get_post_type_archive_link( $cpt[ $arg ] );
				if ( $link ) {
					return $link;
				}
			}
			$link = post_type_exists( 'roh_relic' ) ? get_post_type_archive_link( 'roh_relic' ) : false;
			$url  = $link ? $link : home_url( '/relic-archive/' );
			return '' !== $arg ? add_query_arg( 'view', rawurlencode( $arg ), $url ) : $url;
		case 'map':
			return home_url( '/expedition-map/' );
		case 'passport':
			return home_url( '/passport/' . ( '' !== $arg ? '#' . rawurlencode( $arg ) : '' ) );
		case 'mission':
			return home_url( '/mission/' );
		case 'account':
			if ( $woo && function_exists( 'wc_get_page_permalink' ) ) {
				return wc_get_page_permalink( 'myaccount' );
			}
			return is_user_logged_in() ? admin_url( 'profile.php' ) : wp_login_url( home_url( '/' ) );
		case 'cart':
			return $woo && function_exists( 'wc_get_cart_url' ) ? wc_get_cart_url() : home_url( '/shop/#cart-status' );
		case 'youtube':
			return esc_url_raw( (string) get_theme_mod( 'roh_youtube_url', '' ) );
	}
	return home_url( '/' );
}

/**
 * Resolve the expedition for the current context.
 *
 * Order: explicit id → current roh_expedition post meta/slug → current product meta →
 * theme fallback route.
 *
 * @param string $explicit Explicit id from a block attribute.
 */
function roh_theme_current_expedition_id( string $explicit = '' ): string {
	if ( '' !== $explicit ) {
		return $explicit;
	}
	$route = roh_theme_route();
	if ( ! empty( $route['expedition_id'] ) ) {
		return (string) $route['expedition_id'];
	}
	$post = get_post();
	if ( $post instanceof WP_Post && is_singular() ) {
		$meta = (string) get_post_meta( $post->ID, '_roh_expedition_id', true );
		if ( '' !== $meta ) {
			return $meta;
		}
		if ( 'roh_expedition' === $post->post_type ) {
			$e = roh_theme_expedition_by_slug( $post->post_name );
			if ( $e ) {
				return $e['id'];
			}
		}
	}
	return '';
}
