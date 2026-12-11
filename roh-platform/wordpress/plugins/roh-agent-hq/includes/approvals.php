<?php
/**
 * Approval Center API.
 *
 * roh_request_approval() / roh_decide_approval() — see docs/CONTRACT.md.
 * Nothing external happens before an approval is `approved`; approving records the
 * decision only — any follow-up work must be queued explicitly.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

add_action( 'roh_approval_decided', 'roh_hq_on_approval_decided', 10, 3 );

/**
 * Approval types => capability required to decide them.
 */
function roh_hq_approval_types(): array {
	return array(
		'creative_spend'      => 'roh_approve_expenses',
		'production_expense'  => 'roh_approve_expenses',
		'travel_expense'      => 'roh_approve_expenses',
		'website_publication' => 'roh_approve_publication',
		'product_publication' => 'roh_approve_publication',
		'public_statement'    => 'roh_approve_publication',
		'supplier_outreach'   => 'roh_manage_artisans',
		'milestone_transition' => 'roh_manage_expeditions',
	);
}

/**
 * Capability for an approval type ('' for unknown types).
 */
function roh_hq_approval_capability( string $type ): string {
	$types = roh_hq_approval_types();
	return $types[ $type ] ?? '';
}

/**
 * Can the current user decide at least one approval type?
 */
function roh_hq_user_can_decide_any(): bool {
	foreach ( array_unique( roh_hq_approval_types() ) as $cap ) {
		if ( current_user_can( $cap ) ) {
			return true;
		}
	}
	return false;
}

if ( ! function_exists( 'roh_request_approval' ) ) {
	/**
	 * Request an owner approval.
	 *
	 * @param string $type    One of roh_hq_approval_types().
	 * @param string $title   Human title.
	 * @param array  $payload Structured details (stored as JSON).
	 * @param array  $opts    requested_by_agent, amount_minor (int), currency, expires_in (seconds), task_id, dedupe_key.
	 * @return int Approval id, or 0 on invalid input.
	 */
	function roh_request_approval( string $type, string $title, array $payload, array $opts = array() ): int {
		global $wpdb;
		if ( '' === roh_hq_approval_capability( $type ) ) {
			return 0;
		}
		$title = sanitize_text_field( $title );
		if ( '' === $title ) {
			return 0;
		}
		if ( ! empty( $opts['task_id'] ) ) {
			$payload['_task_id'] = (int) $opts['task_id'];
		}
		if ( ! empty( $opts['dedupe_key'] ) ) {
			$payload['_dedupe_key'] = sanitize_key( $opts['dedupe_key'] );
			foreach ( roh_hq_get_approvals( array( 'status' => 'pending', 'type' => $type, 'limit' => 200 ) ) as $existing ) {
				if ( ( $existing['payload']['_dedupe_key'] ?? '' ) === $payload['_dedupe_key'] ) {
					return (int) $existing['id'];
				}
			}
		}
		$agent    = sanitize_key( $opts['requested_by_agent'] ?? '' );
		$currency = strtoupper( preg_replace( '/[^A-Za-z]/', '', (string) ( $opts['currency'] ?? 'USD' ) ) );
		$expires  = ! empty( $opts['expires_in'] ) ? roh_hq_now( max( 60, (int) $opts['expires_in'] ) ) : null;
		$ok       = $wpdb->insert(
			roh_hq_table( 'approvals' ),
			array(
				'type'               => $type,
				'title'              => mb_substr( $title, 0, 255 ),
				'payload'            => roh_hq_json( $payload ),
				'status'             => 'pending',
				'requested_by_agent' => $agent,
				'requested_at'       => roh_hq_now(),
				'expires_at'         => $expires,
				'amount_minor'       => (int) ( $opts['amount_minor'] ?? 0 ),
				'currency'           => 3 === strlen( $currency ) ? $currency : 'USD',
			),
			array( '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
		);
		if ( ! $ok ) {
			return 0;
		}
		$id = (int) $wpdb->insert_id;
		roh_hq_audit( 'approval_requested', 'approval', (string) $id, array( 'type' => $type, 'agent' => $agent, 'amount_minor' => (int) ( $opts['amount_minor'] ?? 0 ) ) );
		do_action( 'roh_approval_requested', $id, roh_hq_get_approval( $id ) );
		return $id;
	}
}

if ( ! function_exists( 'roh_decide_approval' ) ) {
	/**
	 * Decide a pending approval as the current user.
	 *
	 * @param int    $id       Approval id.
	 * @param string $decision approved|rejected.
	 * @param string $note     Decision note.
	 * @return true|WP_Error
	 */
	function roh_decide_approval( int $id, string $decision, string $note = '' ) {
		global $wpdb;
		if ( ! in_array( $decision, array( 'approved', 'rejected' ), true ) ) {
			return new WP_Error( 'roh_invalid_decision', 'Decision must be approved or rejected.', array( 'status' => 400 ) );
		}
		$approval = roh_hq_get_approval( $id );
		if ( ! $approval ) {
			return new WP_Error( 'roh_approval_not_found', 'Approval not found.', array( 'status' => 404 ) );
		}
		$cap = roh_hq_approval_capability( $approval['type'] );
		if ( '' === $cap || ! current_user_can( $cap ) ) {
			roh_hq_audit( 'approval_decision_denied', 'approval', (string) $id, array( 'type' => $approval['type'], 'required_cap' => $cap ) );
			return new WP_Error( 'roh_forbidden', 'You are not allowed to decide this approval.', array( 'status' => 403 ) );
		}
		if ( 'pending' !== $approval['status'] ) {
			return new WP_Error( 'roh_approval_not_pending', 'This approval has already been ' . $approval['status'] . '.', array( 'status' => 409 ) );
		}
		$table   = roh_hq_table( 'approvals' );
		$updated = $wpdb->query(
			$wpdb->prepare(
				"UPDATE {$table} SET status = %s, decided_by = %d, decided_at = %s, decision_note = %s WHERE id = %d AND status = 'pending'",
				$decision,
				get_current_user_id(),
				roh_hq_now(),
				sanitize_textarea_field( $note ),
				$id
			)
		);
		if ( 1 !== (int) $updated ) {
			return new WP_Error( 'roh_approval_not_pending', 'This approval was decided concurrently.', array( 'status' => 409 ) );
		}
		$approval = roh_hq_get_approval( $id );
		roh_hq_audit( 'approval_' . $decision, 'approval', (string) $id, array( 'type' => $approval['type'], 'note' => $approval['decision_note'], 'amount_minor' => $approval['amount_minor'] ) );
		do_action( 'roh_approval_decided', $id, $decision, $approval );
		return true;
	}
}

/**
 * Normalize an approval row.
 */
function roh_hq_format_approval( array $row ): array {
	$row['id']           = (int) $row['id'];
	$row['amount_minor'] = (int) $row['amount_minor'];
	$row['decided_by']   = (int) $row['decided_by'];
	$row['payload']      = roh_hq_unjson( $row['payload'] );
	$row['capability']   = roh_hq_approval_capability( $row['type'] );
	return $row;
}

/**
 * One approval.
 */
function roh_hq_get_approval( int $id ): ?array {
	global $wpdb;
	$table = roh_hq_table( 'approvals' );
	$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $id ), ARRAY_A );
	return $row ? roh_hq_format_approval( $row ) : null;
}

/**
 * List approvals.
 *
 * @param array $args status, type, agent, limit.
 */
function roh_hq_get_approvals( array $args = array() ): array {
	global $wpdb;
	$table  = roh_hq_table( 'approvals' );
	$where  = array( '1=1' );
	$params = array();
	if ( ! empty( $args['status'] ) ) {
		$where[]  = 'status = %s';
		$params[] = (string) $args['status'];
	}
	if ( ! empty( $args['type'] ) ) {
		$where[]  = 'type = %s';
		$params[] = (string) $args['type'];
	}
	if ( ! empty( $args['agent'] ) ) {
		$where[]  = 'requested_by_agent = %s';
		$params[] = (string) $args['agent'];
	}
	$params[] = max( 1, min( 500, (int) ( $args['limit'] ?? 100 ) ) );
	$sql      = "SELECT * FROM {$table} WHERE " . implode( ' AND ', $where ) . ' ORDER BY requested_at DESC, id DESC LIMIT %d';
	$rows     = $wpdb->get_results( $wpdb->prepare( $sql, $params ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	return array_map( 'roh_hq_format_approval', (array) $rows );
}

/**
 * Expire pending approvals past their expires_at. Returns count.
 */
function roh_hq_expire_approvals(): int {
	global $wpdb;
	$table = roh_hq_table( 'approvals' );
	$ids   = $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$table} WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at < %s", roh_hq_now() ) );
	$n     = 0;
	foreach ( (array) $ids as $id ) {
		$done = $wpdb->query( $wpdb->prepare( "UPDATE {$table} SET status = 'expired', decided_at = %s WHERE id = %d AND status = 'pending'", roh_hq_now(), (int) $id ) );
		if ( 1 === (int) $done ) {
			++$n;
			$approval = roh_hq_get_approval( (int) $id );
			roh_hq_audit( 'approval_expired', 'approval', (string) $id, array( 'type' => $approval['type'] ) );
			do_action( 'roh_approval_decided', (int) $id, 'expired', $approval );
		}
	}
	return $n;
}

/**
 * When all approvals linked to a needs_approval task are decided, settle the task.
 * Approved → completed. Rejected/expired → cancelled. Approval never triggers external work.
 */
function roh_hq_on_approval_decided( $id, $status, $approval ): void {
	$task_id = (int) ( $approval['payload']['_task_id'] ?? 0 );
	if ( ! $task_id ) {
		return;
	}
	$task = roh_hq_get_task( $task_id );
	if ( ! $task || 'needs_approval' !== $task['status'] ) {
		return;
	}
	$ids      = array_map( 'intval', (array) ( $task['result']['approval_ids'] ?? array( (int) $id ) ) );
	$statuses = array();
	foreach ( $ids as $aid ) {
		$a          = roh_hq_get_approval( $aid );
		$statuses[] = $a ? $a['status'] : 'expired';
	}
	if ( in_array( 'pending', $statuses, true ) ) {
		return;
	}
	$result                     = $task['result'];
	$result['approval_outcome'] = array_combine( array_map( 'strval', $ids ), $statuses );
	if ( array( 'approved' ) === array_values( array_unique( $statuses ) ) ) {
		roh_hq_update_task( $task_id, array( 'status' => 'completed', 'result' => $result, 'completed_at' => roh_hq_now() ), 'needs_approval' );
	} else {
		roh_hq_update_task( $task_id, array( 'status' => 'cancelled', 'result' => $result, 'error' => 'Approval not granted (' . implode( ', ', $statuses ) . ').', 'completed_at' => roh_hq_now() ), 'needs_approval' );
	}
}
