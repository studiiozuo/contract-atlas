<?php
/**
 * Styles and scripts. Same files as the static preview, enqueued in the same
 * order. three.js is loaded through the Script Modules API (import map).
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'wp_enqueue_scripts',
	static function () {
		$v   = BC_THEME_VERSION;
		$uri = BC_THEME_URI . '/assets/';

		wp_enqueue_style( 'bc-app', $uri . 'app.css', array(), $v );
		wp_add_inline_style( 'bc-app', '.bc-statusbar{position:relative;z-index:70;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:center;padding:.45rem 1rem;background:#1D1338;color:#FFF8F1;font:500 12px/1.3 "JetBrains Mono",ui-monospace,monospace;letter-spacing:.04em;text-transform:uppercase;text-align:center}.bc-statusbar a{color:#FFD84D;text-decoration:underline;text-underline-offset:3px}.bc-statusbar-dot{width:8px;height:8px;border-radius:50%;background:#FF5FA8}' );

		$js = array(
			'bc-data'    => array( 'js/data.js', array() ),
			'bc-images'  => array( 'js/images.js', array( 'bc-data' ) ),
			'bc-mockups' => array( 'js/mockups.js', array( 'bc-images' ) ),
			'bc-scenes'  => array( 'js/scenes.js', array( 'bc-mockups' ) ),
			'gsap'       => array( 'vendor/gsap.min.js', array() ),
			'gsap-st'    => array( 'vendor/ScrollTrigger.min.js', array( 'gsap' ) ),
			'lenis'      => array( 'vendor/lenis.min.js', array() ),
			'bc-nexus'   => array( 'js/nexus.js', array() ),
			'bc-app'     => array( 'js/app.js', array( 'bc-scenes', 'gsap-st', 'lenis', 'bc-nexus' ) ),
			'bc-motion'  => array( 'js/motion.js', array( 'bc-app' ) ),
			'bc-slogan'  => array( 'js/slogan.js', array( 'bc-app' ) ),
			'bc-bathbg'  => array( 'js/bathbg.js', array() ),
			'bc-eps-dock' => array( 'js/eps-dock.js', array( 'bc-episodes' ) ),
			'bc-pages'   => array( 'js/pages.js', array( 'bc-app' ) ),
			'bc-agents-manifest' => array( 'js/agents-manifest.js', array() ),
			'bc-console' => array( 'js/console.js', array( 'bc-app', 'bc-agents-manifest' ) ),
			'bc-agents'  => array( 'js/agents.js', array( 'bc-console', 'bc-agents-manifest' ) ),
			'bc-episodes' => array( 'js/episodes.js', array( 'bc-app' ) ),
			'bc-hero'     => array( 'js/hero.js', array( 'bc-app' ) ),
		);
		foreach ( $js as $handle => $def ) {
			wp_enqueue_script( $handle, $uri . $def[0], $def[1], $v, array( 'in_footer' => true ) );
		}

		// Founder-only agents join the Agent Floor for administrators only.
		$founder_agents = is_readable( __DIR__ . '/agents-founder.php' ) && current_user_can( 'manage_options' ) ? include __DIR__ . '/agents-founder.php' : array();
		if ( is_array( $founder_agents ) && $founder_agents ) {
			wp_add_inline_script( 'bc-agents-manifest', 'window.BC_AGENT_MANIFEST&&Array.prototype.push.apply(window.BC_AGENT_MANIFEST.agents,' . wp_json_encode( $founder_agents, JSON_HEX_TAG | JSON_HEX_AMP ) . ');', 'after' );
		}
		wp_add_inline_script( 'bc-data', 'window.BC_WP = ' . wp_json_encode( bc_bridge_payload() ) . ';', 'before' );
		// images.js holds paths relative to the preview root; make them absolute.
		wp_add_inline_script(
			'bc-images',
			'(function(b,o){if(!o)return;(function f(x){for(var k in x){var v=x[k];if(typeof v==="string"&&v.indexOf("assets/")===0){x[k]=b+v.slice(7);}else if(v&&typeof v==="object"){f(v);}}})(o);})(window.BC_WP.assets,window.BC_IMG);'
		);

		wp_register_script_module( 'three', $uri . 'vendor/three/three.module.min.js', array(), '0.170.0' );
		wp_register_script_module( 'bc-logo3d', $uri . 'js/logo3d.js', array( 'three' ), $v );
		// Nexus VFX: mounts only on the ULTRA tier (see src/nexus-fx).
		wp_register_script_module( 'bc-nexus-fx', $uri . 'js/nexus-fx.js', array( 'three' ), $v );
		// Only the small loader is fetched with the page. It imports the 3D
		// modules (and three.js) after load, when they are needed: dynamic
		// dependencies go in the import map but are not preloaded.
		wp_enqueue_script_module(
			'bc-fx-boot',
			$uri . 'js/fx-boot.js',
			array(
				array( 'id' => 'bc-logo3d', 'import' => 'dynamic' ),
				array( 'id' => 'bc-nexus-fx', 'import' => 'dynamic' ),
			),
			$v
		);
	}
);
