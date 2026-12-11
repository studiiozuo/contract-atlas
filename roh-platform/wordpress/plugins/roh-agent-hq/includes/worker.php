<?php
/**
 * Queue worker for internal tasks.
 *
 * Scheduling: Action Scheduler (as_schedule_recurring_action) when available, otherwise a
 * WP-Cron event on a custom 5-minute interval. Each tick: expire approvals, release expired
 * leases, then claim and run up to N internal tasks. claude_code tasks are never executed here.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

const ROH_HQ_WORKER_HOOK = 'roh_hq_worker_tick';
const ROH_HQ_DAILY_HOOK  = 'roh_hq_daily_digest';

add_filter( 'cron_schedules', 'roh_hq_cron_schedules' );
add_action( ROH_HQ_WORKER_HOOK, 'roh_hq_worker_tick' );
add_action( ROH_HQ_DAILY_HOOK, 'roh_hq_queue_daily_digest' );
add_action( 'roh_hq_task_created', 'roh_hq_kick_worker' );
add_action( 'init', 'roh_hq_ensure_schedule', 20 );

/**
 * Custom 5-minute interval.
 */
function roh_hq_cron_schedules( array $schedules ): array {
	$schedules['roh_hq_five_minutes'] = array(
		'interval' => 5 * MINUTE_IN_SECONDS,
		'display'  => 'Every 5 minutes (ROH HQ worker)',
	);
	return $schedules;
}

/**
 * Is Action Scheduler available?
 */
function roh_hq_has_action_scheduler(): bool {
	return function_exists( 'as_schedule_recurring_action' ) && function_exists( 'as_has_scheduled_action' );
}

/**
 * Schedule worker + daily digest.
 */
function roh_hq_schedule_worker(): void {
	if ( roh_hq_has_action_scheduler() ) {
		if ( ! as_has_scheduled_action( ROH_HQ_WORKER_HOOK, array(), 'roh-hq' ) ) {
			as_schedule_recurring_action( time() + 60, 5 * MINUTE_IN_SECONDS, ROH_HQ_WORKER_HOOK, array(), 'roh-hq' );
		}
		if ( ! as_has_scheduled_action( ROH_HQ_DAILY_HOOK, array(), 'roh-hq' ) ) {
			as_schedule_recurring_action( time() + HOUR_IN_SECONDS, DAY_IN_SECONDS, ROH_HQ_DAILY_HOOK, array(), 'roh-hq' );
		}
		// Do not double-run on WP-Cron.
		wp_clear_scheduled_hook( ROH_HQ_WORKER_HOOK );
		wp_clear_scheduled_hook( ROH_HQ_DAILY_HOOK );
		return;
	}
	if ( ! wp_next_scheduled( ROH_HQ_WORKER_HOOK ) ) {
		wp_schedule_event( time() + 60, 'roh_hq_five_minutes', ROH_HQ_WORKER_HOOK );
	}
	if ( ! wp_next_scheduled( ROH_HQ_DAILY_HOOK ) ) {
		wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', ROH_HQ_DAILY_HOOK );
	}
}

/**
 * Unschedule everything.
 */
function roh_hq_unschedule_worker(): void {
	wp_clear_scheduled_hook( ROH_HQ_WORKER_HOOK );
	wp_clear_scheduled_hook( ROH_HQ_DAILY_HOOK );
	if ( function_exists( 'as_unschedule_all_actions' ) ) {
		as_unschedule_all_actions( ROH_HQ_WORKER_HOOK, array(), 'roh-hq' );
		as_unschedule_all_actions( ROH_HQ_DAILY_HOOK, array(), 'roh-hq' );
	}
}

/**
 * Re-create the schedule if it went missing (cheap check, admin/cron requests only).
 */
function roh_hq_ensure_schedule(): void {
	if ( ( is_admin() || wp_doing_cron() ) && ! roh_hq_has_action_scheduler() && ! wp_next_scheduled( ROH_HQ_WORKER_HOOK ) ) {
		roh_hq_schedule_worker();
	}
}

/**
 * When an internal task is created, ask Action Scheduler for a prompt async run.
 */
function roh_hq_kick_worker( $task_id ): void {
	if ( function_exists( 'as_enqueue_async_action' ) ) {
		$task = roh_hq_get_task( (int) $task_id );
		if ( $task && 'internal' === $task['executor'] ) {
			as_enqueue_async_action( ROH_HQ_WORKER_HOOK, array(), 'roh-hq' );
		}
	}
}

/**
 * Max tasks per tick.
 */
function roh_hq_worker_batch_size(): int {
	return max( 1, min( 50, (int) apply_filters( 'roh_hq_worker_batch_size', (int) get_option( 'roh_hq_worker_batch_size', 5 ) ) ) );
}

/**
 * Worker tick. Returns a summary array.
 *
 * @param int|null $max Override batch size.
 */
function roh_hq_worker_tick( $max = null ): array {
	$lock = 'roh_hq_worker_lock';
	if ( get_transient( $lock ) ) {
		return array( 'skipped' => 'another worker run is in progress' );
	}
	set_transient( $lock, 1, 4 * MINUTE_IN_SECONDS );
	$summary = array(
		'expired_approvals' => 0,
		'released_leases'   => 0,
		'processed'         => array(),
	);
	try {
		$summary['expired_approvals'] = roh_hq_expire_approvals();
		$summary['released_leases']   = roh_hq_release_expired_leases();
		$max                          = null === $max || '' === $max ? roh_hq_worker_batch_size() : max( 1, (int) $max );
		$worker_id                    = 'internal:' . substr( wp_generate_uuid4(), 0, 8 );
		$candidates                   = roh_hq_get_tasks(
			array(
				'status'      => 'queued',
				'executor'    => 'internal',
				'limit'       => $max,
				'queue_order' => true,
			)
		);
		foreach ( $candidates as $candidate ) {
			$task = roh_hq_claim_task( $candidate['id'], $worker_id, 10 * MINUTE_IN_SECONDS, 'internal' );
			if ( is_wp_error( $task ) ) {
				continue;
			}
			$summary['processed'][ $task['id'] ] = roh_hq_execute_internal_task( $task );
		}
	} finally {
		delete_transient( $lock );
	}
	update_option( 'roh_hq_worker_last_run', array( 'at' => roh_hq_now(), 'summary' => $summary ), false );
	return $summary;
}

/**
 * Daily: queue one commander.daily_queue task (skips if one is already open).
 */
function roh_hq_queue_daily_digest(): void {
	$open = roh_hq_get_tasks(
		array(
			'status'    => array( 'queued', 'claimed', 'running' ),
			'agent_key' => 'commander',
			'limit'     => 20,
		)
	);
	foreach ( $open as $t ) {
		if ( 'daily_queue' === $t['type'] ) {
			return;
		}
	}
	roh_hq_create_task(
		array(
			'agent_key'  => 'commander',
			'type'       => 'daily_queue',
			'title'      => 'Daily owner approval queue',
			'priority'   => 80,
			'created_by' => 0,
		)
	);
}
