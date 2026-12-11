<?php
/**
 * Audit logging: engine roh_audit() when available, otherwise a bounded fallback log
 * stored in the non-autoloaded option roh_hq_audit_fallback (last 500 entries).
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * Record an audit entry.
 */
function roh_hq_audit( string $action, string $object_type, string $object_id, array $context = array() ): void {
	if ( function_exists( 'roh_audit' ) ) {
		roh_audit( $action, $object_type, $object_id, $context );
		return;
	}
	$log   = get_option( 'roh_hq_audit_fallback', array() );
	$log   = is_array( $log ) ? $log : array();
	$log[] = array(
		'at'          => roh_hq_now(),
		'user_id'     => get_current_user_id(),
		'action'      => $action,
		'object_type' => $object_type,
		'object_id'   => $object_id,
		'context'     => $context,
	);
	if ( count( $log ) > 500 ) {
		$log = array_slice( $log, -500 );
	}
	update_option( 'roh_hq_audit_fallback', $log, false );
}

/**
 * Fallback log entries (newest last).
 */
function roh_hq_audit_fallback_entries(): array {
	$log = get_option( 'roh_hq_audit_fallback', array() );
	return is_array( $log ) ? $log : array();
}
