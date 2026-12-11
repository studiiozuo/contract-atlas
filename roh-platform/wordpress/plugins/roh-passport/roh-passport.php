<?php
/**
 * Plugin Name:       ROH Expedition Passport
 * Description:       THE ROH EXPEDITION PASSPORT — a free, gamified, non-financial passport. Stamps are awarded per expedition when an order settles (engine hook roh_order_settled) and revoked on full reversal. Stamps, levels and badges have no monetary value, are non-transferable and are not investments.
 * Version:           0.1.0
 * Requires at least: 6.4
 * Requires PHP:      8.1
 * Author:            Relics of Humanity
 * License:           GPL-2.0-or-later
 * Text Domain:       roh-passport
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

define( 'ROH_PASSPORT_VERSION', '0.1.0' );
define( 'ROH_PASSPORT_DB_VERSION', 1 );
define( 'ROH_PASSPORT_FILE', __FILE__ );
define( 'ROH_PASSPORT_DIR', plugin_dir_path( __FILE__ ) );
define( 'ROH_PASSPORT_URL', plugin_dir_url( __FILE__ ) );

/**
 * Disclaimer shown wherever stamps / levels are displayed.
 */
define(
	'ROH_PASSPORT_DISCLAIMER',
	'Passport stamps, levels and badges are free, symbolic records of participation. They have no monetary value, cannot be bought, sold or transferred, are not investments, and confer no ownership, profit share or financial return.'
);

require_once ROH_PASSPORT_DIR . 'includes/schema.php';
require_once ROH_PASSPORT_DIR . 'includes/expeditions.php';
require_once ROH_PASSPORT_DIR . 'includes/stamps.php';
require_once ROH_PASSPORT_DIR . 'includes/signup.php';
require_once ROH_PASSPORT_DIR . 'includes/votes.php';
require_once ROH_PASSPORT_DIR . 'includes/rest.php';
require_once ROH_PASSPORT_DIR . 'includes/render.php';
require_once ROH_PASSPORT_DIR . 'includes/privacy.php';
require_once ROH_PASSPORT_DIR . 'includes/admin.php';

register_activation_hook( __FILE__, 'roh_passport_activate' );

/**
 * Activation: run migrations.
 */
function roh_passport_activate(): void {
	roh_passport_migrate();
}

// Run pending migrations on version bump (cheap option check).
add_action( 'plugins_loaded', 'roh_passport_maybe_migrate', 5 );

/**
 * Run migrations when the stored schema version is behind.
 */
function roh_passport_maybe_migrate(): void {
	if ( (int) get_option( 'roh_passport_db_version', 0 ) < ROH_PASSPORT_DB_VERSION ) {
		roh_passport_migrate();
	}
}
