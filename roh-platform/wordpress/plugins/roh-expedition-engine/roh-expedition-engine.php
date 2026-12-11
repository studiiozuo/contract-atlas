<?php
/**
 * Plugin Name:       ROH Expedition Engine
 * Description:       Expedition records, append-only funding ledger, allocation engine, milestones and public funding API for ROH — Relics of Humanity.
 * Version:           0.1.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Author:            ROH — Relics of Humanity
 * License:           GPL-2.0-or-later
 * Text Domain:       roh
 *
 * @package ROH\Engine
 */

defined( 'ABSPATH' ) || exit;

define( 'ROH_ENGINE_VERSION', '0.1.0' );
define( 'ROH_ENGINE_FILE', __FILE__ );
define( 'ROH_ENGINE_DIR', plugin_dir_path( __FILE__ ) );
define( 'ROH_ENGINE_URL', plugin_dir_url( __FILE__ ) );

foreach ( array( 'money', 'allocation-calculator', 'schema', 'audit', 'settings', 'capabilities', 'post-types', 'expeditions', 'milestones', 'budgets', 'ledger', 'funding', 'content', 'seeder', 'webhooks', 'rate-limiter', 'attribution', 'bundle-inventory', 'woocommerce-adapter', 'rest', 'admin', 'abilities' ) as $roh_file ) {
	require_once ROH_ENGINE_DIR . "includes/class-{$roh_file}.php";
}
require_once ROH_ENGINE_DIR . 'includes/functions.php';

register_activation_hook(
	__FILE__,
	function () {
		ROH\Engine\Schema::maybe_migrate();
		ROH\Engine\Capabilities::install();
		ROH\Engine\Post_Types::register();
		flush_rewrite_rules();
		if ( ! wp_next_scheduled( 'roh_engine_hourly' ) ) {
			wp_schedule_event( time() + 300, 'hourly', 'roh_engine_hourly' );
		}
	}
);

register_deactivation_hook(
	__FILE__,
	function () {
		wp_clear_scheduled_hook( 'roh_engine_hourly' );
		flush_rewrite_rules();
	}
);

add_action( 'plugins_loaded', array( ROH\Engine\Schema::class, 'maybe_migrate' ), 5 );
add_action( 'init', array( ROH\Engine\Post_Types::class, 'register' ) );
add_action( 'rest_api_init', array( ROH\Engine\Rest::class, 'register' ) );
add_action( 'save_post_roh_expedition', array( ROH\Engine\Expeditions::class, 'flush' ) );
ROH\Engine\Attribution::init();
ROH\Engine\Abilities::init();

if ( is_admin() ) {
	ROH\Engine\Admin::init();
}

add_action(
	'plugins_loaded',
	function () {
		if ( class_exists( 'WooCommerce' ) ) {
			ROH\Engine\WooCommerce_Adapter::init();
		}
	},
	20
);

// Background work: Action Scheduler when available (ships with WooCommerce), else WP-Cron.
add_action(
	'roh_engine_hourly',
	function () {
		ROH\Engine\Ledger::settle_matured();
		ROH\Engine\Milestones::recalculate();
	}
);
add_action(
	'init',
	function () {
		if ( function_exists( 'as_has_scheduled_action' ) && ! as_has_scheduled_action( 'roh_engine_hourly' ) ) {
			as_schedule_recurring_action( time() + 300, HOUR_IN_SECONDS, 'roh_engine_hourly', array(), 'roh' );
			wp_clear_scheduled_hook( 'roh_engine_hourly' );
		}
	}
);
add_action( 'roh_recalculate_milestones', fn() => ROH\Engine\Milestones::recalculate() );
