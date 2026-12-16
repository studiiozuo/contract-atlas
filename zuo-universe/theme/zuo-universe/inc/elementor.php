<?php
/**
 * Optional Elementor compatibility. The theme never requires Elementor;
 * when it is active this registers theme locations and a "Zuo Universe module"
 * widget so the interactive modules can be placed in Elementor layouts.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** Modules that can be placed anywhere (template-parts/module-{key}.php). */
function zuo_modules(): array {
	return array(
		'nexus'        => __( 'The Nexus (3D portal navigation)', 'zuo-universe' ),
		'economics'    => __( 'Production economics calculator', 'zuo-universe' ),
		'pipeline'     => __( 'Animation production pipeline', 'zuo-universe' ),
		'capabilities' => __( 'Capability matrix', 'zuo-universe' ),
		'timeline'     => __( 'Founder timeline', 'zuo-universe' ),
		'command'      => __( 'AI command center (sandbox)', 'zuo-universe' ),
		'agents'       => __( 'Agent network', 'zuo-universe' ),
		'ventures'     => __( 'Venture district', 'zuo-universe' ),
		'merch'        => __( 'IP gallery (3D merchandise)', 'zuo-universe' ),
		'inquiry'      => __( 'Inquiry form', 'zuo-universe' ),
	);
}

/** Render a module by key. */
function zuo_render_module( string $key, array $args = array() ): void {
	if ( isset( zuo_modules()[ $key ] ) ) {
		zuo_part( 'module-' . $key, $args );
	}
}

/** Shortcode for classic editor / block editor use: [zuo_module name="economics"]. */
add_shortcode(
	'zuo_module',
	static function ( $atts ) {
		$atts = shortcode_atts( array( 'name' => '' ), $atts, 'zuo_module' );
		ob_start();
		zuo_render_module( sanitize_key( $atts['name'] ) );
		return (string) ob_get_clean();
	}
);

add_action(
	'elementor/theme/register_locations',
	static function ( $manager ) {
		$manager->register_all_core_location();
	}
);

add_action(
	'elementor/widgets/register',
	static function ( $widgets_manager ) {
		if ( ! class_exists( '\Elementor\Widget_Base' ) ) {
			return;
		}
		require_once ZUO_DIR . '/inc/class-zuo-elementor-widget.php';
		$widgets_manager->register( new Zuo_Elementor_Widget() );
	}
);

add_action(
	'elementor/elements/categories_registered',
	static function ( $elements_manager ) {
		$elements_manager->add_category( 'zuo-universe', array( 'title' => __( 'Zuo Universe', 'zuo-universe' ), 'icon' => 'eicon-globe' ) );
	}
);

/** Load the front-end bundle inside Elementor previews too. */
add_action( 'elementor/preview/enqueue_scripts', 'zuo_vite_enqueue' );
