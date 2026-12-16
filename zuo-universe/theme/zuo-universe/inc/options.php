<?php
/**
 * Theme settings: one option array, with typed defaults and sanitisation.
 *
 * Everything the founder may want to change without touching code lives here
 * (or in the custom post types). Edited from Zuo Universe → Settings.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

const ZUO_OPTION = 'zuo_settings';

/**
 * Sections that can be switched on and off individually.
 *
 * @return array<string,string> key => label
 */
function zuo_toggleable_sections(): array {
	return array(
		'studio'       => __( 'The Animation Studio', 'zuo-universe' ),
		'lab'          => __( 'The Engineering Laboratory', 'zuo-universe' ),
		'agency'       => __( 'The PixelSpun Agency', 'zuo-universe' ),
		'gallery'      => __( 'The Intellectual Property Gallery', 'zuo-universe' ),
		'ventures'     => __( 'The Venture District', 'zuo-universe' ),
		'capabilities' => __( 'The Capability Matrix', 'zuo-universe' ),
		'timeline'     => __( 'Founder Timeline', 'zuo-universe' ),
		'command'      => __( 'AI Command Center demo', 'zuo-universe' ),
		'nextbuild'    => __( 'The Next Build (inquiries)', 'zuo-universe' ),
		'testimonials' => __( 'Testimonials', 'zuo-universe' ),
		'resume'       => __( 'Résumé page', 'zuo-universe' ),
	);
}

/**
 * Default settings. Figures are founder-reported and labelled as such on the site.
 */
function zuo_default_settings(): array {
	$sections = array();
	foreach ( array_keys( zuo_toggleable_sections() ) as $key ) {
		$sections[ $key ] = 1;
	}
	// No testimonials exist yet: off until real, permissioned ones are added.
	$sections['testimonials'] = 0;

	return array(
		// Identity.
		'name'              => 'Yang Zuo',
		'title'             => 'AI Creative Technologist & Founder',
		'secondary_titles'  => "AI Animation Studio Director\nAI Production Pipeline Architect\nAgentic Systems Developer\nDigital Media Entrepreneur\nCreative Director\nIntellectual Property Developer\nStructural Engineering Graduate\nCapital Markets Entrepreneur",
		'tagline'           => 'One Mind. Infinite Creation.',
		'statement'         => 'Building animation studios, intelligent systems, digital businesses and original intellectual property through artificial intelligence.',
		'disciplines'       => 'AI Animation • Intelligent Systems • Digital Ventures',
		'education'         => 'University of California, San Diego — Structural Engineering',
		'contact_email'     => '',
		'social_links'      => '',
		'sections'          => $sections,

		// Opening cinematic.
		'intro_enabled'     => 1,
		'intro_seconds'     => 4,
		'intro_once'        => 1,

		// 3D environment.
		'scene_quality'     => 'auto', // auto|high|medium|low|static.
		'particle_count'    => 6000,
		'accent_color'      => '#3d8bff',
		'scene_enabled'     => 1,

		// Production economics (founder-reported, illustrative).
		'econ_duration'     => 90,
		'econ_hours'        => 1,
		'econ_cost'         => 100,
		'econ_revenue'      => 500,
		'econ_episodes'     => 12,
		'econ_note'         => 'Founder-reported, illustrative figures. Not independently audited financial results. Contribution is shown before founder labour and overhead.',

		// Capability matrix.
		'show_scores'       => 1,
		'overall_score'     => 86,
		'scores_note'       => 'Provisional, qualitative AI-assisted self-assessment. Not a certification or an independently verified industry ranking.',

		// Inquiries.
		'inquiry_recipients' => '',
		'inquiry_notify'     => 1,
		'inquiry_retention'  => 365,
		'privacy_note'       => 'Your details are stored securely in this site\'s database and used only to reply to your inquiry. They are never sold or shared. Ask at any time and they will be deleted.',

		// Optional Python service.
		'python_api_url'    => '',
		'analytics_enabled' => 0,
	);
}

/**
 * Get all settings merged over defaults.
 */
function zuo_settings(): array {
	$stored   = get_option( ZUO_OPTION, array() );
	$defaults = zuo_default_settings();
	$merged   = array_merge( $defaults, is_array( $stored ) ? $stored : array() );
	$merged['sections'] = array_merge( $defaults['sections'], is_array( $merged['sections'] ) ? $merged['sections'] : array() );
	return $merged;
}

/**
 * Read one setting.
 *
 * @param string $key Setting key.
 * @return mixed
 */
function zuo_opt( string $key ) {
	$all = zuo_settings();
	return $all[ $key ] ?? null;
}

/** Whether a section is enabled. */
function zuo_section_enabled( string $key ): bool {
	$sections = zuo_opt( 'sections' );
	return ! empty( $sections[ $key ] );
}

/**
 * Sanitize the settings array on save.
 *
 * @param mixed $input Raw input.
 */
function zuo_sanitize_settings( $input ): array {
	$defaults = zuo_default_settings();
	$current  = zuo_settings();
	$input    = is_array( $input ) ? $input : array();
	$out      = $current;

	$text_fields = array( 'name', 'title', 'tagline', 'disciplines', 'education', 'accent_color', 'scene_quality' );
	foreach ( $text_fields as $f ) {
		if ( isset( $input[ $f ] ) ) {
			$out[ $f ] = sanitize_text_field( wp_unslash( $input[ $f ] ) );
		}
	}
	$area_fields = array( 'secondary_titles', 'statement', 'econ_note', 'scores_note', 'privacy_note', 'social_links' );
	foreach ( $area_fields as $f ) {
		if ( isset( $input[ $f ] ) ) {
			$out[ $f ] = sanitize_textarea_field( wp_unslash( $input[ $f ] ) );
		}
	}
	if ( isset( $input['contact_email'] ) ) {
		$out['contact_email'] = sanitize_email( wp_unslash( $input['contact_email'] ) );
	}
	if ( isset( $input['inquiry_recipients'] ) ) {
		$emails = array_filter( array_map( 'sanitize_email', array_map( 'trim', explode( ',', wp_unslash( $input['inquiry_recipients'] ) ) ) ), 'is_email' );
		$out['inquiry_recipients'] = implode( ', ', $emails );
	}
	if ( isset( $input['python_api_url'] ) ) {
		$out['python_api_url'] = esc_url_raw( wp_unslash( $input['python_api_url'] ), array( 'https', 'http' ) );
	}

	$num = array(
		'intro_seconds'     => array( 3, 5 ),
		'particle_count'    => array( 500, 20000 ),
		'econ_duration'     => array( 1, 7200 ),
		'econ_hours'        => array( 0, 1000 ),
		'econ_cost'         => array( 0, 10000000 ),
		'econ_revenue'      => array( 0, 10000000 ),
		'econ_episodes'     => array( 1, 1000 ),
		'overall_score'     => array( 0, 100 ),
		'inquiry_retention' => array( 30, 3650 ),
	);
	foreach ( $num as $f => $range ) {
		if ( isset( $input[ $f ] ) && is_numeric( $input[ $f ] ) ) {
			$out[ $f ] = max( $range[0], min( $range[1], 0 + $input[ $f ] ) );
		}
	}

	// Checkboxes are only processed for the tab that was submitted.
	$tab_checkboxes = array(
		'general'     => array(),
		'experience'  => array( 'intro_enabled', 'intro_once', 'scene_enabled' ),
		'metrics'     => array( 'show_scores' ),
		'inquiries'   => array( 'inquiry_notify', 'analytics_enabled' ),
	);
	$tab = isset( $input['_tab'] ) ? sanitize_key( $input['_tab'] ) : '';
	foreach ( $tab_checkboxes[ $tab ] ?? array() as $f ) {
		$out[ $f ] = empty( $input[ $f ] ) ? 0 : 1;
	}
	if ( 'general' === $tab ) {
		$sections = array();
		foreach ( array_keys( zuo_toggleable_sections() ) as $key ) {
			$sections[ $key ] = empty( $input['sections'][ $key ] ) ? 0 : 1;
		}
		$out['sections'] = $sections;
	}

	if ( ! in_array( $out['scene_quality'], array( 'auto', 'high', 'medium', 'low', 'static' ), true ) ) {
		$out['scene_quality'] = 'auto';
	}
	if ( ! preg_match( '/^#[0-9a-fA-F]{6}$/', (string) $out['accent_color'] ) ) {
		$out['accent_color'] = $defaults['accent_color'];
	}
	unset( $out['_tab'] );
	return $out;
}

add_action(
	'init',
	static function () {
		register_setting(
			'zuo_settings_group',
			ZUO_OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => 'zuo_sanitize_settings',
				'default'           => zuo_default_settings(),
				'show_in_rest'      => false,
			)
		);
	}
);
