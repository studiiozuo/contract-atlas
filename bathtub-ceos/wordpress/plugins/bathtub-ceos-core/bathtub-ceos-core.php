<?php
/**
 * Plugin Name: BATHTUB CEOs Core
 * Description: Business rules for the BATHTUB CEOs store: products stay drafts until the founder approves them, price changes on live products need approval, revocable preview links, an append-only audit log, commerce and payment guards, a draft catalogue importer and a manual supplier export.
 * Version: 0.3.5
 * Requires at least: 6.5
 * Requires PHP: 8.1
 * Requires Plugins: woocommerce
 * Author: BATHTUB CEOs
 * Text Domain: bathtub-ceos-core
 * License: Proprietary
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

define( 'BC_CORE_VERSION', '0.3.5' );
define( 'BC_CORE_FILE', __FILE__ );
define( 'BC_CORE_DIR', plugin_dir_path( __FILE__ ) );
define( 'BC_CORE_URL', plugin_dir_url( __FILE__ ) );

/** Capability to approve publishing, prices, launch, ordering and payments. */
const BC_CAP_APPROVE = 'bc_approve';
/** Capability to see draft products on the storefront. */
const BC_CAP_PREVIEW = 'bc_view_drafts';

require BC_CORE_DIR . 'includes/class-audit-log.php';
require BC_CORE_DIR . 'includes/class-settings.php';
require BC_CORE_DIR . 'includes/class-preview-links.php';
require BC_CORE_DIR . 'includes/class-approvals.php';
require BC_CORE_DIR . 'includes/class-commerce-guard.php';
require BC_CORE_DIR . 'includes/class-catalog.php';
require BC_CORE_DIR . 'includes/class-setup.php';
require BC_CORE_DIR . 'includes/class-bootstrap.php';
require BC_CORE_DIR . 'includes/adapters/interface-supplier-adapter.php';
require BC_CORE_DIR . 'includes/adapters/class-manual-supplier-adapter.php';
require BC_CORE_DIR . 'includes/class-admin.php';
require BC_CORE_DIR . 'includes/class-radar.php';
require BC_CORE_DIR . 'includes/class-episodes.php';
require BC_CORE_DIR . 'includes/class-episode-goals.php';
require BC_CORE_DIR . 'includes/functions.php';
if ( defined( 'WP_CLI' ) && WP_CLI ) {
	require BC_CORE_DIR . 'includes/class-cli.php';
}

register_activation_hook( __FILE__, array( 'BC_Core_Installer', 'activate' ) );

/**
 * Activation: tables + capabilities. Deactivation and uninstall keep the
 * audit log (see uninstall.php).
 */
final class BC_Core_Installer {

	public static function activate(): void {
		BC_Audit_Log::install();
		BC_Preview_Links::install();
		$admin = get_role( 'administrator' );
		if ( $admin ) {
			$admin->add_cap( BC_CAP_APPROVE );
			$admin->add_cap( BC_CAP_PREVIEW );
		}
		update_option( 'bc_core_db_version', BC_CORE_VERSION, false );
		BC_Audit_Log::record( 'plugin.activated', 'plugin', 0, array( 'version' => BC_CORE_VERSION ) );
	}
}

add_action(
	'plugins_loaded',
	static function () {
		if ( get_option( 'bc_core_db_version' ) !== BC_CORE_VERSION ) {
			BC_Core_Installer::activate();
		}
		BC_Preview_Links::init();
		BC_Approvals::init();
		BC_Commerce_Guard::init();
		BC_Admin::init();
		BC_Radar::init();
		BC_Episodes::init();
		BC_Episode_Goals::init();
		BC_Bootstrap::init();
		add_action( 'init', array( 'BC_Setup', 'link_policies' ), 20 );
	}
);
