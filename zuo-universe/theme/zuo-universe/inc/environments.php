<?php
/**
 * The Nexus environments: registry, URLs and template routing.
 *
 * Every environment has its own indexable URL, rendered server-side by
 * template-parts/environment-{key}.php, and an optional WebGL scene layered on top.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/**
 * Environment registry. `portal` marks the six Nexus portals.
 */
function zuo_environments(): array {
	$envs = array(
		'studio'       => array(
			'nav'     => __( 'Studio', 'zuo-universe' ),
			'slug'    => 'animation-studio',
			'title'   => __( 'The Animation Studio', 'zuo-universe' ),
			'kicker'  => __( 'Bathtub CEOs · Virtual production theater', 'zuo-universe' ),
			'summary' => __( 'Series, episodes, case studies and the AI animation pipeline behind them — with honest production economics.', 'zuo-universe' ),
			'portal'  => 1,
			'index'   => '01',
		),
		'lab'          => array(
			'nav'     => __( 'Lab', 'zuo-universe' ),
			'slug'    => 'engineering-lab',
			'title'   => __( 'The Engineering Laboratory', 'zuo-universe' ),
			'kicker'  => __( 'Agentic systems · Contract Atlas · PixelSpun Workforce', 'zuo-universe' ),
			'summary' => __( 'Autonomous agent architectures, mapped node by node, with real systems clearly separated from demonstrations.', 'zuo-universe' ),
			'portal'  => 1,
			'index'   => '02',
		),
		'agency'       => array(
			'nav'     => __( 'Agency', 'zuo-universe' ),
			'slug'    => 'pixelspun-agency',
			'title'   => __( 'The PixelSpun Agency', 'zuo-universe' ),
			'kicker'  => __( 'Websites · Automation · Lead generation', 'zuo-universe' ),
			'summary' => __( 'Custom WordPress, immersive 3D sites and the AI systems that make a small business run like a large one.', 'zuo-universe' ),
			'portal'  => 1,
			'index'   => '03',
		),
		'gallery'      => array(
			'nav'     => __( 'Gallery', 'zuo-universe' ),
			'slug'    => 'ip-gallery',
			'title'   => __( 'The Intellectual Property Gallery', 'zuo-universe' ),
			'kicker'  => __( 'National Bag Grabbers · Characters · Merchandise', 'zuo-universe' ),
			'summary' => __( 'Original characters, apparel and collectible concepts — inspect them in 3D.', 'zuo-universe' ),
			'portal'  => 1,
			'index'   => '04',
		),
		'ventures'     => array(
			'nav'     => __( 'Ventures', 'zuo-universe' ),
			'slug'    => 'venture-district',
			'title'   => __( 'The Venture District', 'zuo-universe' ),
			'kicker'  => __( 'Five ventures · One operating system', 'zuo-universe' ),
			'summary' => __( 'A city where each building is a business: what it solves, who it serves and how far along it really is.', 'zuo-universe' ),
			'portal'  => 1,
			'index'   => '05',
		),
		'capabilities' => array(
			'nav'     => __( 'Capabilities', 'zuo-universe' ),
			'slug'    => 'capability-matrix',
			'title'   => __( 'The Capability Matrix', 'zuo-universe' ),
			'kicker'  => __( 'Provisional assessment · Evidence linked', 'zuo-universe' ),
			'summary' => __( 'A multidisciplinary skill map where every claim links to the work that supports it.', 'zuo-universe' ),
			'portal'  => 1,
			'index'   => '06',
		),
		'command'      => array(
			'nav'     => __( 'Command', 'zuo-universe' ),
			'slug'    => 'command-center',
			'title'   => __( 'AI Command Center', 'zuo-universe' ),
			'kicker'  => __( 'Sandbox · Sample data · No external calls', 'zuo-universe' ),
			'summary' => __( 'Start a simulated animation production and watch agents move it through every stage.', 'zuo-universe' ),
			'portal'  => 0,
			'index'   => '07',
		),
		'timeline'     => array(
			'nav'     => __( 'Timeline', 'zuo-universe' ),
			'slug'    => 'founder-timeline',
			'title'   => __( 'Founder Timeline', 'zuo-universe' ),
			'kicker'  => __( 'Engineering · Commerce · Creative direction · AI', 'zuo-universe' ),
			'summary' => __( 'How structural engineering, apparel, capital markets and AI converge into one practice.', 'zuo-universe' ),
			'portal'  => 0,
			'index'   => '08',
		),
		'nextbuild'    => array(
			'nav'     => __( 'Contact', 'zuo-universe' ),
			'slug'    => 'next-build',
			'title'   => __( 'The Next Build', 'zuo-universe' ),
			'kicker'  => __( 'Hire · Commission · Build · Partner', 'zuo-universe' ),
			'summary' => __( 'Four ways to start working together.', 'zuo-universe' ),
			'portal'  => 0,
			'index'   => '09',
		),
		'resume'       => array(
			'nav'     => __( 'Résumé', 'zuo-universe' ),
			'slug'    => 'resume',
			'title'   => __( 'Résumé', 'zuo-universe' ),
			'kicker'  => __( 'Confirmed information only', 'zuo-universe' ),
			'summary' => __( 'A printable résumé built only from confirmed founder information.', 'zuo-universe' ),
			'portal'  => 0,
			'index'   => '10',
		),
	);
	foreach ( $envs as $key => &$env ) {
		$env['key'] = $key;
		$env['url'] = home_url( '/' . $env['slug'] . '/' );
	}
	return apply_filters( 'zuo_environments', $envs );
}

/** Enabled environments only. */
function zuo_enabled_environments(): array {
	return array_filter( zuo_environments(), static fn( $e ) => zuo_section_enabled( $e['key'] ) );
}

/** Current environment key, or ''. */
function zuo_current_environment(): string {
	return (string) get_query_var( 'zuo_env' );
}

add_filter(
	'query_vars',
	static function ( array $vars ) {
		$vars[] = 'zuo_env';
		return $vars;
	}
);

/** Rewrite rules for environment URLs. */
function zuo_add_rewrites(): void {
	foreach ( zuo_environments() as $key => $env ) {
		add_rewrite_rule( '^' . preg_quote( $env['slug'], '/' ) . '/?$', 'index.php?zuo_env=' . $key, 'top' );
	}
}
add_action( 'init', 'zuo_add_rewrites' );

/** Flush rules once after the theme is switched or updated. */
add_action(
	'init',
	static function () {
		if ( get_option( 'zuo_rewrite_version' ) !== ZUO_VERSION ) {
			flush_rewrite_rules( false );
			update_option( 'zuo_rewrite_version', ZUO_VERSION );
		}
	},
	99
);
add_action( 'after_switch_theme', static fn() => delete_option( 'zuo_rewrite_version' ) );

/** Route environment requests to the environment template, 404 if disabled. */
add_filter(
	'template_include',
	static function ( string $template ) {
		$key = zuo_current_environment();
		if ( '' === $key ) {
			return $template;
		}
		$envs = zuo_environments();
		if ( ! isset( $envs[ $key ] ) || ! zuo_section_enabled( $key ) ) {
			global $wp_query;
			$wp_query->set_404();
			status_header( 404 );
			return get_404_template();
		}
		return ZUO_DIR . '/environment.php';
	}
);

/** Environment requests are not 404s and not the blog home. */
add_action(
	'parse_query',
	static function ( WP_Query $q ) {
		if ( $q->is_main_query() && $q->get( 'zuo_env' ) ) {
			$q->is_home     = false;
			$q->is_404      = false;
			$q->is_page     = false;
			$q->is_singular = false;
		}
	}
);

/**
 * Environment routes carry no posts of their own; without this, WP::handle_404()
 * marks them 404 whenever the main query is empty (e.g. a site with no blog posts).
 * Disabled environments are still turned into 404s by the template_include filter.
 */
add_filter(
	'pre_handle_404',
	static function ( bool $preempt, WP_Query $q ): bool {
		if ( $q->is_main_query() && $q->get( 'zuo_env' ) ) {
			status_header( 200 );
			return true;
		}
		return $preempt;
	},
	10,
	2
);

/** Document title for environments. */
add_filter(
	'document_title_parts',
	static function ( array $parts ) {
		$key  = zuo_current_environment();
		$envs = zuo_environments();
		if ( $key && isset( $envs[ $key ] ) ) {
			$parts['title'] = $envs[ $key ]['title'];
		}
		return $parts;
	}
);
