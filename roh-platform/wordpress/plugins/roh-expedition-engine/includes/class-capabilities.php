<?php
/**
 * ROH capabilities and the roh_owner role.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Capabilities {

	public const CAPS = array(
		'roh_view_dashboard',
		'roh_manage_expeditions',
		'roh_manage_agents',
		'roh_manage_finances',
		'roh_approve_expenses',
		'roh_approve_publication',
		'roh_manage_artisans',
	);

	public static function install(): void {
		$admin = get_role( 'administrator' );
		if ( $admin ) {
			foreach ( self::CAPS as $cap ) {
				$admin->add_cap( $cap );
			}
		}
		$owner_caps = array_fill_keys( self::CAPS, true ) + array( 'read' => true );
		if ( ! get_role( 'roh_owner' ) ) {
			add_role( 'roh_owner', 'ROH Owner', $owner_caps );
		} else {
			$role = get_role( 'roh_owner' );
			foreach ( self::CAPS as $cap ) {
				$role->add_cap( $cap );
			}
		}
	}

	public static function uninstall(): void {
		foreach ( array( 'administrator' ) as $r ) {
			$role = get_role( $r );
			if ( $role ) {
				foreach ( self::CAPS as $cap ) {
					$role->remove_cap( $cap );
				}
			}
		}
		remove_role( 'roh_owner' );
	}
}
