<?php
/**
 * Plugin Name:       ROH Expedition HQ
 * Description:       Private owner dashboard and real task queue for the 12 ROH agents. Internal executors run deterministic in-WordPress work; Claude Code tasks are claimed by an external worker over REST. Nothing external happens before an owner approval.
 * Version:           0.1.0
 * Requires at least: 6.4
 * Requires PHP:      8.1
 * Author:            Relics of Humanity
 * License:           GPL-2.0-or-later
 * Text Domain:       roh-agent-hq
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

define( 'ROH_HQ_VERSION', '0.1.0' );
define( 'ROH_HQ_DB_VERSION', 1 );
define( 'ROH_HQ_FILE', __FILE__ );
define( 'ROH_HQ_DIR', plugin_dir_path( __FILE__ ) );
define( 'ROH_HQ_URL', plugin_dir_url( __FILE__ ) );

require_once ROH_HQ_DIR . 'includes/schema.php';
require_once ROH_HQ_DIR . 'includes/capabilities.php';
require_once ROH_HQ_DIR . 'includes/audit.php';
require_once ROH_HQ_DIR . 'includes/agents.php';
require_once ROH_HQ_DIR . 'includes/approvals.php';
require_once ROH_HQ_DIR . 'includes/tasks.php';
require_once ROH_HQ_DIR . 'includes/executors.php';
require_once ROH_HQ_DIR . 'includes/worker.php';
require_once ROH_HQ_DIR . 'includes/levels.php';
require_once ROH_HQ_DIR . 'includes/dashboard-data.php';
require_once ROH_HQ_DIR . 'includes/rest.php';
if ( is_admin() ) {
	require_once ROH_HQ_DIR . 'admin/admin.php';
}

register_activation_hook( __FILE__, 'roh_hq_activate' );
register_deactivation_hook( __FILE__, 'roh_hq_deactivate' );

/**
 * Activation: schema, capabilities, worker schedule.
 */
function roh_hq_activate(): void {
	roh_hq_migrate();
	roh_hq_grant_capabilities();
	roh_hq_schedule_worker();
}

/**
 * Deactivation: unschedule the worker (data is kept).
 */
function roh_hq_deactivate(): void {
	roh_hq_unschedule_worker();
}

add_action( 'plugins_loaded', 'roh_hq_maybe_migrate', 5 );

/**
 * Migrate on version bump.
 */
function roh_hq_maybe_migrate(): void {
	if ( (int) get_option( 'roh_hq_db_version', 0 ) < ROH_HQ_DB_VERSION ) {
		roh_hq_migrate();
		roh_hq_grant_capabilities();
	}
}
