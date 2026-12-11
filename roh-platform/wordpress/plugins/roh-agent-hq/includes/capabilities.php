<?php
/**
 * Capabilities (docs/CONTRACT.md). The engine grants the same set; granting here too is
 * idempotent so HQ works when the engine is not active.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * All ROH capabilities.
 */
function roh_hq_capabilities(): array {
	return array(
		'roh_view_dashboard',
		'roh_manage_expeditions',
		'roh_manage_agents',
		'roh_manage_finances',
		'roh_approve_expenses',
		'roh_approve_publication',
		'roh_manage_artisans',
	);
}

/**
 * Grant caps to administrator and create role roh_owner.
 */
function roh_hq_grant_capabilities(): void {
	$admin = get_role( 'administrator' );
	if ( $admin ) {
		foreach ( roh_hq_capabilities() as $cap ) {
			if ( ! $admin->has_cap( $cap ) ) {
				$admin->add_cap( $cap );
			}
		}
	}
	$owner = get_role( 'roh_owner' );
	if ( ! $owner ) {
		$owner = add_role( 'roh_owner', 'ROH Owner', array( 'read' => true ) );
	}
	if ( $owner ) {
		foreach ( roh_hq_capabilities() as $cap ) {
			if ( ! $owner->has_cap( $cap ) ) {
				$owner->add_cap( $cap );
			}
		}
	}
}
