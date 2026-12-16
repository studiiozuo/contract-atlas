<?php
/**
 * Search: meta description, Open Graph, canonical, JSON-LD, sitemap provider.
 * Skips its own meta tags when a dedicated SEO plugin is active.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** Whether an SEO plugin is handling meta tags. */
function zuo_seo_plugin_active(): bool {
	return defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) || class_exists( 'AIOSEO\\Plugin\\AIOSEO' );
}

/** Description for the current view. */
function zuo_meta_description(): string {
	$envs = zuo_environments();
	$key  = zuo_current_environment();
	if ( $key && isset( $envs[ $key ] ) ) {
		return $envs[ $key ]['summary'];
	}
	if ( is_singular() ) {
		$post = get_queried_object();
		$text = has_excerpt( $post ) ? get_the_excerpt( $post ) : (string) zuo_field( $post->ID, 'summary' );
		if ( ! $text ) {
			$text = wp_strip_all_tags( (string) $post->post_content );
		}
		if ( $text ) {
			return wp_trim_words( $text, 30, '…' );
		}
	}
	return zuo_opt( 'name' ) . ' — ' . zuo_opt( 'title' ) . '. ' . zuo_opt( 'statement' );
}

/** Canonical URL of the current view. */
function zuo_canonical(): string {
	$envs = zuo_environments();
	$key  = zuo_current_environment();
	if ( $key && isset( $envs[ $key ] ) ) {
		return $envs[ $key ]['url'];
	}
	if ( is_singular() ) {
		return (string) get_permalink();
	}
	if ( is_front_page() ) {
		return home_url( '/' );
	}
	return '';
}

add_action(
	'wp_head',
	static function () {
		if ( zuo_seo_plugin_active() ) {
			return;
		}
		$desc  = zuo_meta_description();
		$url   = zuo_canonical();
		$title = wp_get_document_title();
		$image = '';
		if ( is_singular() && has_post_thumbnail() ) {
			$image = (string) get_the_post_thumbnail_url( null, 'zuo-wide' );
		}
		if ( ! $image ) {
			$image = ZUO_URI . '/assets/img/og-default.jpg';
		}
		printf( '<meta name="description" content="%s">' . "\n", esc_attr( $desc ) );
		if ( $url && zuo_current_environment() ) {
			printf( '<link rel="canonical" href="%s">' . "\n", esc_url( $url ) );
		}
		$og = array(
			'og:type'        => is_singular() && ! is_front_page() ? 'article' : 'website',
			'og:title'       => $title,
			'og:description' => $desc,
			'og:url'         => $url ?: home_url( '/' ),
			'og:site_name'   => get_bloginfo( 'name' ),
			'og:image'       => $image,
		);
		foreach ( $og as $p => $c ) {
			printf( '<meta property="%1$s" content="%2$s">' . "\n", esc_attr( $p ), esc_attr( $c ) );
		}
		echo '<meta name="twitter:card" content="summary_large_image">' . "\n";
	},
	5
);

/** Person + Organization + CreativeWork structured data. */
function zuo_structured_data(): array {
	$s      = zuo_settings();
	$home   = home_url( '/' );
	$same   = array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $s['social_links'] ) ), static fn( $u ) => (bool) wp_http_validate_url( $u ) ) );
	$person = array(
		'@type'       => 'Person',
		'@id'         => $home . '#person',
		'name'        => $s['name'],
		'jobTitle'    => $s['title'],
		'description' => $s['statement'],
		'url'         => $home,
		'alumniOf'    => array(
			'@type' => 'CollegeOrUniversity',
			'name'  => 'University of California, San Diego',
		),
		'knowsAbout'  => array( 'AI animation', 'Agentic systems', 'Creative direction', 'WordPress development', 'Structural engineering' ),
	);
	if ( $same ) {
		$person['sameAs'] = $same;
	}
	$graph = array( $person );

	$founded = array();
	foreach ( zuo_items( 'zuo_venture' ) as $v ) {
		$org = array(
			'@type'       => 'Organization',
			'@id'         => get_permalink( $v ) . '#org',
			'name'        => get_the_title( $v ),
			'description' => (string) zuo_field( $v->ID, 'product' ) ?: (string) zuo_field( $v->ID, 'tagline' ),
			'founder'     => array( '@id' => $home . '#person' ),
		);
		$url = (string) zuo_field( $v->ID, 'url' );
		if ( $url ) {
			$org['url'] = $url;
		}
		$graph[]   = $org;
		$founded[] = array( '@id' => $org['@id'] );
	}

	if ( is_singular( array( 'zuo_project', 'zuo_series', 'zuo_case_study', 'zuo_episode', 'zuo_character', 'zuo_merch' ) ) ) {
		$post    = get_queried_object();
		$types   = array(
			'zuo_series'  => 'CreativeWorkSeries',
			'zuo_episode' => 'Episode',
		);
		$work    = array(
			'@type'       => $types[ $post->post_type ] ?? 'CreativeWork',
			'@id'         => get_permalink( $post ) . '#work',
			'name'        => get_the_title( $post ),
			'url'         => get_permalink( $post ),
			'creator'     => array( '@id' => $home . '#person' ),
			'description' => zuo_meta_description(),
		);
		$status = (string) zuo_field( $post->ID, 'status' );
		if ( $status ) {
			$work['creativeWorkStatus'] = zuo_choices( 'status' )[ $status ] ?? $status;
		}
		if ( has_post_thumbnail( $post ) ) {
			$work['image'] = get_the_post_thumbnail_url( $post, 'zuo-wide' );
		}
		$graph[] = $work;
	}

	return array(
		'@context' => 'https://schema.org',
		'@graph'   => $graph,
	);
}

add_action(
	'wp_head',
	static function () {
		echo '<script type="application/ld+json">' . wp_json_encode( zuo_structured_data(), JSON_UNESCAPED_SLASHES ) . "</script>\n";
	},
	6
);

/** Add the environments to the core XML sitemap. */
add_action(
	'init',
	static function () {
		if ( ! function_exists( 'wp_register_sitemap_provider' ) ) {
			return;
		}
		require_once ZUO_DIR . '/inc/class-zuo-sitemap-provider.php';
		wp_register_sitemap_provider( 'zuo', new Zuo_Sitemap_Provider() );
	}
);

/** Keep private / admin-only types out of sitemaps. */
add_filter(
	'wp_sitemaps_post_types',
	static function ( array $types ) {
		unset( $types['zuo_inquiry'], $types['zuo_skill'], $types['zuo_timeline'], $types['zuo_testimonial'] );
		return $types;
	}
);
add_filter( 'wp_sitemaps_add_provider', static fn( $provider, $name ) => 'users' === $name ? false : $provider, 10, 2 );
