<?php
/**
 * Task queue: create, claim (lease), run, complete, retry, fail.
 *
 * Lifecycle: queued → claimed → running → completed | needs_approval → (completed | cancelled)
 *            any attempt failure → queued again until attempts reach the max (3) → failed.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

const ROH_HQ_TASK_STATUSES = array( 'queued', 'claimed', 'running', 'needs_approval', 'completed', 'failed', 'cancelled' );
const ROH_HQ_EXECUTORS     = array( 'internal', 'claude_code' );

/**
 * Max attempts before a task is marked failed.
 */
function roh_hq_max_attempts(): int {
	return max( 1, (int) apply_filters( 'roh_hq_max_attempts', 3 ) );
}

/**
 * Normalize a task row.
 */
function roh_hq_format_task( array $row ): array {
	foreach ( array( 'id', 'priority', 'attempts', 'created_by' ) as $k ) {
		$row[ $k ] = (int) $row[ $k ];
	}
	$row['input']  = roh_hq_unjson( $row['input'] );
	$row['result'] = roh_hq_unjson( $row['result'] );
	return $row;
}

/**
 * One task.
 */
function roh_hq_get_task( int $id ): ?array {
	global $wpdb;
	$table = roh_hq_table( 'tasks' );
	$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $id ), ARRAY_A );
	return $row ? roh_hq_format_task( $row ) : null;
}

/**
 * List tasks.
 *
 * @param array $args status (string|array), agent_key, executor, limit, offset.
 */
function roh_hq_get_tasks( array $args = array() ): array {
	global $wpdb;
	$table  = roh_hq_table( 'tasks' );
	$where  = array( '1=1' );
	$params = array();
	if ( ! empty( $args['status'] ) ) {
		$statuses = array_values( array_intersect( (array) $args['status'], ROH_HQ_TASK_STATUSES ) );
		if ( $statuses ) {
			$where[] = 'status IN (' . implode( ',', array_fill( 0, count( $statuses ), '%s' ) ) . ')';
			$params  = array_merge( $params, $statuses );
		}
	}
	if ( ! empty( $args['agent_key'] ) ) {
		$where[]  = 'agent_key = %s';
		$params[] = (string) $args['agent_key'];
	}
	if ( ! empty( $args['executor'] ) ) {
		$where[]  = 'executor = %s';
		$params[] = (string) $args['executor'];
	}
	$params[] = max( 1, min( 500, (int) ( $args['limit'] ?? 50 ) ) );
	$params[] = max( 0, (int) ( $args['offset'] ?? 0 ) );
	$order    = ! empty( $args['queue_order'] ) ? 'priority DESC, id ASC' : 'id DESC';
	$sql      = "SELECT * FROM {$table} WHERE " . implode( ' AND ', $where ) . " ORDER BY {$order} LIMIT %d OFFSET %d";
	$rows     = $wpdb->get_results( $wpdb->prepare( $sql, $params ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	return array_map( 'roh_hq_format_task', (array) $rows );
}

/**
 * Create a task.
 *
 * @param array $args agent_key, type, title, input (array), priority (0-100), executor (optional), created_by.
 * @return int|WP_Error Task id.
 */
function roh_hq_create_task( array $args ) {
	global $wpdb;
	$agent_key = sanitize_key( $args['agent_key'] ?? '' );
	if ( ! roh_hq_agent( $agent_key ) ) {
		return new WP_Error( 'roh_unknown_agent', 'Unknown agent.', array( 'status' => 400 ) );
	}
	$type = preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) ( $args['type'] ?? '' ) ) );
	if ( '' === $type ) {
		return new WP_Error( 'roh_invalid_type', 'Task type is required.', array( 'status' => 400 ) );
	}
	$title = sanitize_text_field( (string) ( $args['title'] ?? '' ) );
	if ( '' === $title ) {
		$title = roh_hq_agent( $agent_key )['name'] . ': ' . $type;
	}
	$input = $args['input'] ?? array();
	if ( ! is_array( $input ) ) {
		return new WP_Error( 'roh_invalid_input', 'Task input must be an object.', array( 'status' => 400 ) );
	}
	$encoded = roh_hq_json( $input );
	if ( strlen( $encoded ) > 65536 ) {
		return new WP_Error( 'roh_input_too_large', 'Task input is too large (64 KB max).', array( 'status' => 400 ) );
	}
	$has_internal = null !== roh_hq_internal_executor( $agent_key, $type );
	$executor     = (string) ( $args['executor'] ?? '' );
	if ( '' === $executor ) {
		$executor = $has_internal ? 'internal' : 'claude_code';
	}
	if ( ! in_array( $executor, ROH_HQ_EXECUTORS, true ) ) {
		return new WP_Error( 'roh_invalid_executor', 'Executor must be internal or claude_code.', array( 'status' => 400 ) );
	}
	if ( 'internal' === $executor && ! $has_internal ) {
		return new WP_Error( 'roh_no_internal_executor', "No internal executor for {$agent_key}.{$type}; use executor claude_code.", array( 'status' => 400 ) );
	}
	$now = roh_hq_now();
	$ok  = $wpdb->insert(
		roh_hq_table( 'tasks' ),
		array(
			'agent_key'  => $agent_key,
			'type'       => $type,
			'title'      => mb_substr( $title, 0, 255 ),
			'input'      => $encoded,
			'status'     => 'queued',
			'priority'   => max( 0, min( 100, (int) ( $args['priority'] ?? 50 ) ) ),
			'executor'   => $executor,
			'attempts'   => 0,
			'created_by' => (int) ( $args['created_by'] ?? get_current_user_id() ),
			'created_at' => $now,
			'updated_at' => $now,
		),
		array( '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%d', '%d', '%s', '%s' )
	);
	if ( ! $ok ) {
		return new WP_Error( 'roh_db_error', 'Could not create task.', array( 'status' => 500 ) );
	}
	$id = (int) $wpdb->insert_id;
	roh_hq_audit( 'task_created', 'agent_task', (string) $id, array( 'agent' => $agent_key, 'type' => $type, 'executor' => $executor ) );
	do_action( 'roh_hq_task_created', $id );
	return $id;
}

/**
 * Update a task (JSON-encodes input/result). Optional optimistic status guard.
 *
 * @return bool True if a row changed.
 */
function roh_hq_update_task( int $id, array $fields, ?string $expected_status = null ): bool {
	global $wpdb;
	$allowed = array( 'status', 'claimed_by', 'claim_expires_at', 'attempts', 'result', 'error', 'completed_at', 'priority', 'title' );
	$set     = array();
	$params  = array();
	foreach ( $fields as $k => $v ) {
		if ( ! in_array( $k, $allowed, true ) ) {
			continue;
		}
		if ( 'result' === $k ) {
			$v = roh_hq_json( $v );
		}
		if ( null === $v ) {
			$set[] = "{$k} = NULL";
			continue;
		}
		$set[]    = in_array( $k, array( 'attempts', 'priority' ), true ) ? "{$k} = %d" : "{$k} = %s";
		$params[] = $v;
	}
	$set[]    = 'updated_at = %s';
	$params[] = roh_hq_now();
	$params[] = $id;
	$table    = roh_hq_table( 'tasks' );
	$sql      = "UPDATE {$table} SET " . implode( ', ', $set ) . ' WHERE id = %d';
	if ( null !== $expected_status ) {
		$sql     .= ' AND status = %s';
		$params[] = $expected_status;
	}
	$n = $wpdb->query( $wpdb->prepare( $sql, $params ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	return (int) $n > 0;
}

/**
 * Atomically claim a queued task with a lease.
 *
 * @return array|WP_Error Claimed task.
 */
function roh_hq_claim_task( int $id, string $worker_id, int $lease_seconds, ?string $executor = null ) {
	global $wpdb;
	$worker_id = substr( preg_replace( '/[^A-Za-z0-9:_\-.]/', '', $worker_id ), 0, 100 );
	if ( '' === $worker_id ) {
		return new WP_Error( 'roh_invalid_worker', 'worker_id is required.', array( 'status' => 400 ) );
	}
	$table  = roh_hq_table( 'tasks' );
	$sql    = "UPDATE {$table} SET status = 'claimed', claimed_by = %s, claim_expires_at = %s, attempts = attempts + 1, updated_at = %s WHERE id = %d AND status = 'queued' AND attempts < %d";
	$params = array( $worker_id, roh_hq_now( max( 30, $lease_seconds ) ), roh_hq_now(), $id, roh_hq_max_attempts() );
	if ( null !== $executor ) {
		$sql     .= ' AND executor = %s';
		$params[] = $executor;
	}
	$n = $wpdb->query( $wpdb->prepare( $sql, $params ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	if ( 1 !== (int) $n ) {
		$task = roh_hq_get_task( $id );
		if ( ! $task ) {
			return new WP_Error( 'roh_task_not_found', 'Task not found.', array( 'status' => 404 ) );
		}
		return new WP_Error( 'roh_task_not_claimable', 'Task is not claimable (status ' . $task['status'] . ', executor ' . $task['executor'] . ').', array( 'status' => 409 ) );
	}
	$task           = roh_hq_get_task( $id );
	$task['run_id'] = roh_hq_start_run( $task );
	roh_hq_audit( 'task_claimed', 'agent_task', (string) $id, array( 'worker' => $worker_id, 'attempt' => $task['attempts'] ) );
	return $task;
}

/**
 * Start a run row.
 */
function roh_hq_start_run( array $task ): int {
	global $wpdb;
	$wpdb->insert(
		roh_hq_table( 'runs' ),
		array(
			'task_id'    => $task['id'],
			'agent_key'  => $task['agent_key'],
			'started_at' => roh_hq_now(),
			'status'     => 'running',
			'log'        => '',
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);
	return (int) $wpdb->insert_id;
}

/**
 * Finish a run row.
 */
function roh_hq_finish_run( int $run_id, string $status, string $log = '', string $preview = '', int $cost_minor = 0, int $tokens = 0 ): void {
	global $wpdb;
	if ( $run_id <= 0 ) {
		return;
	}
	$wpdb->update(
		roh_hq_table( 'runs' ),
		array(
			'finished_at'    => roh_hq_now(),
			'status'         => $status,
			'log'            => $log,
			'output_preview' => mb_substr( $preview, 0, 500 ),
			'cost_minor'     => max( 0, $cost_minor ),
			'tokens'         => max( 0, $tokens ),
		),
		array( 'id' => $run_id ),
		array( '%s', '%s', '%s', '%s', '%d', '%d' ),
		array( '%d' )
	);
}

/**
 * Most recent open run for a task.
 */
function roh_hq_open_run_id( int $task_id ): int {
	global $wpdb;
	$table = roh_hq_table( 'runs' );
	return (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$table} WHERE task_id = %d AND status = 'running' ORDER BY id DESC LIMIT 1", $task_id ) );
}

/**
 * Runs, newest first.
 */
function roh_hq_get_runs( array $args = array() ): array {
	global $wpdb;
	$table  = roh_hq_table( 'runs' );
	$where  = array( '1=1' );
	$params = array();
	if ( ! empty( $args['task_id'] ) ) {
		$where[]  = 'task_id = %d';
		$params[] = (int) $args['task_id'];
	}
	if ( ! empty( $args['agent_key'] ) ) {
		$where[]  = 'agent_key = %s';
		$params[] = (string) $args['agent_key'];
	}
	$params[] = max( 1, min( 200, (int) ( $args['limit'] ?? 20 ) ) );
	$sql      = "SELECT * FROM {$table} WHERE " . implode( ' AND ', $where ) . ' ORDER BY id DESC LIMIT %d';
	return (array) $wpdb->get_results( $wpdb->prepare( $sql, $params ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
}

/**
 * Record a failed attempt: requeue, or fail permanently at max attempts.
 */
function roh_hq_fail_attempt( array $task, string $error, int $run_id = 0, string $log = '' ): string {
	$error = mb_substr( sanitize_textarea_field( $error ), 0, 2000 );
	roh_hq_finish_run( $run_id, 'failed', $log, $error );
	$final = $task['attempts'] >= roh_hq_max_attempts();
	roh_hq_update_task(
		$task['id'],
		array(
			'status'           => $final ? 'failed' : 'queued',
			'claimed_by'       => '',
			'claim_expires_at' => null,
			'error'            => $error,
			'completed_at'     => $final ? roh_hq_now() : null,
		)
	);
	roh_hq_audit( $final ? 'task_failed' : 'task_retry', 'agent_task', (string) $task['id'], array( 'attempt' => $task['attempts'], 'error' => $error ) );
	return $final ? 'failed' : 'queued';
}

/**
 * Re-queue (or fail) tasks whose lease expired. Returns number affected.
 */
function roh_hq_release_expired_leases(): int {
	global $wpdb;
	$table = roh_hq_table( 'tasks' );
	$rows  = $wpdb->get_results(
		$wpdb->prepare( "SELECT * FROM {$table} WHERE status IN ('claimed','running') AND claim_expires_at IS NOT NULL AND claim_expires_at < %s", roh_hq_now() ),
		ARRAY_A
	);
	$n = 0;
	foreach ( (array) $rows as $row ) {
		$task = roh_hq_format_task( $row );
		// Guard against a concurrent completion: only act if still claimed/running with the same claimant.
		$still = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$table} WHERE id = %d AND status IN ('claimed','running') AND claimed_by = %s AND claim_expires_at < %s", $task['id'], $task['claimed_by'], roh_hq_now() ) );
		if ( ! $still ) {
			continue;
		}
		roh_hq_fail_attempt( $task, 'Lease expired (claimed by ' . $task['claimed_by'] . ').', roh_hq_open_run_id( $task['id'] ) );
		++$n;
	}
	return $n;
}

/**
 * Validate a structured agent result.
 * Schema: { summary: string, outputs: array, citations: array, requires_approval: array, next_tasks: array }.
 *
 * @param mixed $result Decoded result.
 * @return true|WP_Error
 */
function roh_hq_validate_result( $result ) {
	if ( ! is_array( $result ) ) {
		return new WP_Error( 'roh_invalid_result', 'Result must be a JSON object.', array( 'status' => 422 ) );
	}
	$errors = array();
	if ( ! isset( $result['summary'] ) || ! is_string( $result['summary'] ) || '' === trim( $result['summary'] ) ) {
		$errors[] = 'summary must be a non-empty string';
	}
	foreach ( array( 'outputs', 'citations', 'requires_approval', 'next_tasks' ) as $key ) {
		if ( ! isset( $result[ $key ] ) || ! is_array( $result[ $key ] ) || ( $result[ $key ] && array_keys( $result[ $key ] ) !== range( 0, count( $result[ $key ] ) - 1 ) ) ) {
			$errors[] = "{$key} must be an array";
		}
	}
	if ( ! $errors ) {
		foreach ( $result['requires_approval'] as $i => $req ) {
			if ( ! is_array( $req ) || '' === roh_hq_approval_capability( (string) ( $req['type'] ?? '' ) ) || empty( $req['title'] ) || ! is_string( $req['title'] ) ) {
				$errors[] = "requires_approval[{$i}] needs a valid type and title";
			}
		}
		foreach ( $result['next_tasks'] as $i => $nt ) {
			if ( ! is_array( $nt ) || ! roh_hq_agent( (string) ( $nt['agent_key'] ?? '' ) ) || empty( $nt['type'] ) ) {
				$errors[] = "next_tasks[{$i}] needs a known agent_key and a type";
			}
		}
	}
	if ( strlen( roh_hq_json( $result ) ) > 262144 ) {
		$errors[] = 'result exceeds 256 KB';
	}
	return $errors ? new WP_Error( 'roh_invalid_result', 'Result failed schema validation: ' . implode( '; ', $errors ), array( 'status' => 422, 'errors' => $errors ) ) : true;
}

/**
 * Store a validated result: create requested approvals and settle status.
 * next_tasks are recorded as suggestions only (not auto-queued) unless the
 * option roh_hq_auto_queue_next_tasks is enabled.
 *
 * @return string Final status.
 */
function roh_hq_store_result( array $task, array $result, int $run_id, string $log = '', int $cost_minor = 0, int $tokens = 0 ): string {
	$approval_ids = array_map( 'intval', (array) ( $result['approval_ids'] ?? array() ) );
	foreach ( $result['requires_approval'] as $req ) {
		$aid = roh_request_approval(
			(string) $req['type'],
			(string) $req['title'],
			is_array( $req['payload'] ?? null ) ? $req['payload'] : array( 'details' => (string) ( $req['details'] ?? '' ) ),
			array(
				'requested_by_agent' => $task['agent_key'],
				'amount_minor'       => (int) ( $req['amount_minor'] ?? 0 ),
				'currency'           => (string) ( $req['currency'] ?? 'USD' ),
				'task_id'            => $task['id'],
				'dedupe_key'         => (string) ( $req['dedupe_key'] ?? '' ),
			)
		);
		if ( $aid ) {
			$approval_ids[] = $aid;
		}
	}
	$approval_ids           = array_values( array_unique( array_filter( $approval_ids ) ) );
	$result['approval_ids'] = $approval_ids;

	if ( $result['next_tasks'] && get_option( 'roh_hq_auto_queue_next_tasks', false ) ) {
		$queued = array();
		foreach ( $result['next_tasks'] as $nt ) {
			$new = roh_hq_create_task( array_merge( $nt, array( 'created_by' => 0 ) ) );
			if ( ! is_wp_error( $new ) ) {
				$queued[] = $new;
			}
		}
		$result['queued_next_task_ids'] = $queued;
	}

	$pending = array_filter( $approval_ids, static fn( $aid ) => ( roh_hq_get_approval( $aid )['status'] ?? '' ) === 'pending' );
	$status  = $pending ? 'needs_approval' : 'completed';
	roh_hq_update_task(
		$task['id'],
		array(
			'status'           => $status,
			'result'           => $result,
			'error'            => '',
			'claim_expires_at' => null,
			'completed_at'     => 'completed' === $status ? roh_hq_now() : null,
		)
	);
	roh_hq_finish_run( $run_id, 'completed', $log, (string) $result['summary'], $cost_minor, $tokens );
	roh_hq_audit( 'task_' . $status, 'agent_task', (string) $task['id'], array( 'approvals' => $approval_ids ) );
	do_action( 'roh_hq_task_finished', $task['id'], $status, $result );
	return $status;
}

/**
 * Complete a claude_code task (external worker).
 *
 * @param array $payload result (object) | error (string), cost_minor, tokens, log.
 * @return array|WP_Error Updated task.
 */
function roh_hq_complete_external_task( int $id, string $worker_id, array $payload ) {
	$task = roh_hq_get_task( $id );
	if ( ! $task ) {
		return new WP_Error( 'roh_task_not_found', 'Task not found.', array( 'status' => 404 ) );
	}
	if ( 'claude_code' !== $task['executor'] ) {
		return new WP_Error( 'roh_wrong_executor', 'Only claude_code tasks are completed externally.', array( 'status' => 409 ) );
	}
	if ( ! in_array( $task['status'], array( 'claimed', 'running' ), true ) || ! hash_equals( $task['claimed_by'], $worker_id ) ) {
		return new WP_Error( 'roh_not_claimant', 'Task is not claimed by this worker.', array( 'status' => 409 ) );
	}
	if ( $task['claim_expires_at'] && $task['claim_expires_at'] < roh_hq_now() ) {
		roh_hq_release_expired_leases();
		return new WP_Error( 'roh_lease_expired', 'Lease expired; the task was re-queued or failed.', array( 'status' => 409 ) );
	}
	$run_id = roh_hq_open_run_id( $id );
	$log    = mb_substr( sanitize_textarea_field( (string) ( $payload['log'] ?? '' ) ), 0, 20000 );
	if ( ! empty( $payload['error'] ) ) {
		roh_hq_fail_attempt( $task, 'Worker error: ' . (string) $payload['error'], $run_id, $log );
		return roh_hq_get_task( $id );
	}
	$result = $payload['result'] ?? null;
	$valid  = roh_hq_validate_result( $result );
	if ( is_wp_error( $valid ) ) {
		roh_hq_fail_attempt( $task, $valid->get_error_message(), $run_id, $log );
		return $valid;
	}
	roh_hq_store_result( $task, $result, $run_id, $log, (int) ( $payload['cost_minor'] ?? 0 ), (int) ( $payload['tokens'] ?? 0 ) );
	return roh_hq_get_task( $id );
}

/**
 * Cancel a task that has not finished.
 */
function roh_hq_cancel_task( int $id ): bool {
	$task = roh_hq_get_task( $id );
	if ( ! $task || in_array( $task['status'], array( 'completed', 'failed', 'cancelled' ), true ) ) {
		return false;
	}
	$ok = roh_hq_update_task( $id, array( 'status' => 'cancelled', 'claimed_by' => '', 'claim_expires_at' => null, 'completed_at' => roh_hq_now() ), $task['status'] );
	if ( $ok ) {
		roh_hq_finish_run( roh_hq_open_run_id( $id ), 'cancelled' );
		roh_hq_audit( 'task_cancelled', 'agent_task', (string) $id );
	}
	return $ok;
}
