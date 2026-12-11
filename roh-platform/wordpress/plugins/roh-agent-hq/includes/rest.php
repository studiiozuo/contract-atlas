<?php
/**
 * REST API (namespace roh/v1, /admin/*). Every route has a capability check.
 * Cookie auth requires the wp_rest nonce (X-WP-Nonce) — enforced by core; the external
 * worker uses application passwords (Basic auth). Writes are rate-limited per user.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

add_action( 'rest_api_init', 'roh_hq_register_routes' );

/**
 * Capability permission callback factory.
 */
function roh_hq_cap_check( string $cap ): callable {
	return static function () use ( $cap ) {
		if ( current_user_can( $cap ) ) {
			return true;
		}
		return new WP_Error( 'rest_forbidden', 'You do not have permission to do this.', array( 'status' => rest_authorization_required_code() ) );
	};
}

/**
 * Per-user write rate limit (default 60/min). Returns WP_Error when exceeded.
 *
 * @return true|WP_Error
 */
function roh_hq_rate_limit( string $bucket = 'write' ) {
	$limit = (int) apply_filters( 'roh_hq_rest_write_limit', 60, $bucket );
	$key   = 'roh_hq_rl_' . $bucket . '_' . get_current_user_id() . '_' . gmdate( 'YmdHi' );
	$n     = (int) get_transient( $key );
	if ( $n >= $limit ) {
		return new WP_Error( 'roh_rate_limited', 'Too many requests — try again in a minute.', array( 'status' => 429 ) );
	}
	set_transient( $key, $n + 1, 2 * MINUTE_IN_SECONDS );
	return true;
}

/**
 * Wrap a write callback with rate limiting.
 */
function roh_hq_limited( callable $cb ): callable {
	return static function ( WP_REST_Request $req ) use ( $cb ) {
		$ok = roh_hq_rate_limit();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		return $cb( $req );
	};
}

/**
 * Routes.
 */
function roh_hq_register_routes(): void {
	$ns      = 'roh/v1';
	$id_arg  = array(
		'id' => array(
			'type'     => 'integer',
			'minimum'  => 1,
			'required' => true,
		),
	);
	$worker  = array(
		'type'     => 'string',
		'required' => true,
		'pattern'  => '^[A-Za-z0-9:_\-.]{3,100}$',
	);

	register_rest_route(
		$ns,
		'/admin/agents',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'roh_hq_rest_agents',
			'permission_callback' => roh_hq_cap_check( 'roh_view_dashboard' ),
		)
	);

	register_rest_route(
		$ns,
		'/admin/tasks',
		array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'roh_hq_rest_list_tasks',
				'permission_callback' => roh_hq_cap_check( 'roh_view_dashboard' ),
				'args'                => array(
					'status'    => array(
						'type'  => 'array',
						'items' => array( 'type' => 'string', 'enum' => ROH_HQ_TASK_STATUSES ),
					),
					'agent_key' => array( 'type' => 'string', 'enum' => array_keys( roh_hq_agents() ) ),
					'executor'  => array( 'type' => 'string', 'enum' => ROH_HQ_EXECUTORS ),
					'limit'     => array( 'type' => 'integer', 'minimum' => 1, 'maximum' => 200, 'default' => 50 ),
					'offset'    => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
				),
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => roh_hq_limited( 'roh_hq_rest_create_task' ),
				'permission_callback' => roh_hq_cap_check( 'roh_manage_agents' ),
				'args'                => array(
					'agent_key' => array( 'type' => 'string', 'required' => true, 'enum' => array_keys( roh_hq_agents() ) ),
					'type'      => array( 'type' => 'string', 'required' => true, 'pattern' => '^[a-z0-9_\-]{1,60}$' ),
					'title'     => array( 'type' => 'string', 'maxLength' => 255, 'sanitize_callback' => 'sanitize_text_field' ),
					'input'     => array( 'type' => 'object', 'default' => array() ),
					'priority'  => array( 'type' => 'integer', 'minimum' => 0, 'maximum' => 100, 'default' => 50 ),
					'executor'  => array( 'type' => 'string', 'enum' => ROH_HQ_EXECUTORS ),
				),
			),
		)
	);

	register_rest_route(
		$ns,
		'/admin/tasks/(?P<id>\d+)',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'roh_hq_rest_get_task',
			'permission_callback' => roh_hq_cap_check( 'roh_view_dashboard' ),
			'args'                => $id_arg,
		)
	);

	register_rest_route(
		$ns,
		'/admin/tasks/(?P<id>\d+)/claim',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => roh_hq_limited( 'roh_hq_rest_claim_task' ),
			'permission_callback' => roh_hq_cap_check( 'roh_manage_agents' ),
			'args'                => $id_arg + array(
				'worker_id'     => $worker,
				'lease_seconds' => array( 'type' => 'integer', 'minimum' => 60, 'maximum' => 7200, 'default' => 1800 ),
			),
		)
	);

	register_rest_route(
		$ns,
		'/admin/tasks/(?P<id>\d+)/complete',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => roh_hq_limited( 'roh_hq_rest_complete_task' ),
			'permission_callback' => roh_hq_cap_check( 'roh_manage_agents' ),
			'args'                => $id_arg + array(
				'worker_id'  => $worker,
				'result'     => array( 'type' => 'object' ),
				'error'      => array( 'type' => 'string', 'maxLength' => 2000 ),
				'cost_minor' => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
				'tokens'     => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
				'log'        => array( 'type' => 'string', 'maxLength' => 20000, 'default' => '' ),
			),
		)
	);

	register_rest_route(
		$ns,
		'/admin/tasks/(?P<id>\d+)/cancel',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => roh_hq_limited( 'roh_hq_rest_cancel_task' ),
			'permission_callback' => roh_hq_cap_check( 'roh_manage_agents' ),
			'args'                => $id_arg,
		)
	);

	register_rest_route(
		$ns,
		'/admin/worker/run',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => roh_hq_limited( static fn( WP_REST_Request $r ) => rest_ensure_response( roh_hq_worker_tick( $r['max'] ) ) ),
			'permission_callback' => roh_hq_cap_check( 'roh_manage_agents' ),
			'args'                => array(
				'max' => array( 'type' => 'integer', 'minimum' => 1, 'maximum' => 50 ),
			),
		)
	);

	register_rest_route(
		$ns,
		'/admin/approvals',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'roh_hq_rest_list_approvals',
			'permission_callback' => roh_hq_cap_check( 'roh_view_dashboard' ),
			'args'                => array(
				'status' => array( 'type' => 'string', 'enum' => array( 'pending', 'approved', 'rejected', 'expired' ), 'default' => 'pending' ),
				'type'   => array( 'type' => 'string', 'enum' => array_keys( roh_hq_approval_types() ) ),
				'limit'  => array( 'type' => 'integer', 'minimum' => 1, 'maximum' => 200, 'default' => 100 ),
			),
		)
	);

	register_rest_route(
		$ns,
		'/admin/approvals/(?P<id>\d+)',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => roh_hq_limited( 'roh_hq_rest_decide' ),
			'permission_callback' => static function () {
				return roh_hq_user_can_decide_any() ? true : new WP_Error( 'rest_forbidden', 'You cannot decide approvals.', array( 'status' => rest_authorization_required_code() ) );
			},
			'args'                => $id_arg + array(
				'decision' => array( 'type' => 'string', 'required' => true, 'enum' => array( 'approved', 'rejected' ) ),
				'note'     => array( 'type' => 'string', 'maxLength' => 2000, 'default' => '', 'sanitize_callback' => 'sanitize_textarea_field' ),
			),
		)
	);

	register_rest_route(
		$ns,
		'/admin/runs',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => static fn( WP_REST_Request $r ) => rest_ensure_response( roh_hq_get_runs( array( 'task_id' => $r['task_id'], 'agent_key' => $r['agent_key'], 'limit' => $r['limit'] ) ) ),
			'permission_callback' => roh_hq_cap_check( 'roh_view_dashboard' ),
			'args'                => array(
				'task_id'   => array( 'type' => 'integer', 'minimum' => 1 ),
				'agent_key' => array( 'type' => 'string', 'enum' => array_keys( roh_hq_agents() ) ),
				'limit'     => array( 'type' => 'integer', 'minimum' => 1, 'maximum' => 100, 'default' => 20 ),
			),
		)
	);
}

/**
 * GET /admin/agents
 */
function roh_hq_rest_agents( WP_REST_Request $req ) {
	return rest_ensure_response(
		array(
			'agents'                  => roh_hq_agent_roster(),
			'levels'                  => roh_hq_levels(),
			'pending_approvals_total' => count( roh_hq_get_approvals( array( 'status' => 'pending', 'limit' => 500 ) ) ),
			'worker_last_run'         => get_option( 'roh_hq_worker_last_run', null ),
			'scheduler'               => roh_hq_has_action_scheduler() ? 'action_scheduler' : 'wp_cron',
			'generated_at'            => gmdate( 'c' ),
		)
	);
}

/**
 * GET /admin/tasks
 */
function roh_hq_rest_list_tasks( WP_REST_Request $req ) {
	return rest_ensure_response(
		roh_hq_get_tasks(
			array(
				'status'    => $req['status'],
				'agent_key' => $req['agent_key'],
				'executor'  => $req['executor'],
				'limit'     => $req['limit'],
				'offset'    => $req['offset'],
				'queue_order' => array( 'queued' ) === array_values( (array) $req['status'] ),
			)
		)
	);
}

/**
 * GET /admin/tasks/{id}
 */
function roh_hq_rest_get_task( WP_REST_Request $req ) {
	$task = roh_hq_get_task( (int) $req['id'] );
	if ( ! $task ) {
		return new WP_Error( 'roh_task_not_found', 'Task not found.', array( 'status' => 404 ) );
	}
	$task['runs'] = roh_hq_get_runs( array( 'task_id' => $task['id'] ) );
	return rest_ensure_response( $task );
}

/**
 * POST /admin/tasks
 */
function roh_hq_rest_create_task( WP_REST_Request $req ) {
	$id = roh_hq_create_task(
		array(
			'agent_key' => (string) $req['agent_key'],
			'type'      => (string) $req['type'],
			'title'     => (string) $req['title'],
			'input'     => (array) $req['input'],
			'priority'  => (int) $req['priority'],
			'executor'  => (string) $req['executor'],
		)
	);
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	return new WP_REST_Response( roh_hq_get_task( $id ), 201 );
}

/**
 * POST /admin/tasks/{id}/claim — claude_code tasks only.
 */
function roh_hq_rest_claim_task( WP_REST_Request $req ) {
	$task = roh_hq_claim_task( (int) $req['id'], (string) $req['worker_id'], (int) $req['lease_seconds'], 'claude_code' );
	if ( is_wp_error( $task ) ) {
		return $task;
	}
	$task['agent']         = roh_hq_agent( $task['agent_key'] );
	$task['result_schema'] = array(
		'summary'           => 'string (required, non-empty)',
		'outputs'           => 'array',
		'citations'         => 'array',
		'requires_approval' => 'array of {type, title, payload?, amount_minor?, currency?}',
		'next_tasks'        => 'array of {agent_key, type, title?, input?}',
	);
	return rest_ensure_response( $task );
}

/**
 * POST /admin/tasks/{id}/complete
 */
function roh_hq_rest_complete_task( WP_REST_Request $req ) {
	$res = roh_hq_complete_external_task(
		(int) $req['id'],
		(string) $req['worker_id'],
		array(
			'result'     => $req['result'],
			'error'      => $req['error'],
			'cost_minor' => (int) $req['cost_minor'],
			'tokens'     => (int) $req['tokens'],
			'log'        => (string) $req['log'],
		)
	);
	return is_wp_error( $res ) ? $res : rest_ensure_response( $res );
}

/**
 * POST /admin/tasks/{id}/cancel
 */
function roh_hq_rest_cancel_task( WP_REST_Request $req ) {
	if ( ! roh_hq_cancel_task( (int) $req['id'] ) ) {
		return new WP_Error( 'roh_task_not_cancellable', 'Task not found or already finished.', array( 'status' => 409 ) );
	}
	return rest_ensure_response( roh_hq_get_task( (int) $req['id'] ) );
}

/**
 * GET /admin/approvals
 */
function roh_hq_rest_list_approvals( WP_REST_Request $req ) {
	$list = roh_hq_get_approvals(
		array(
			'status' => $req['status'],
			'type'   => $req['type'],
			'limit'  => $req['limit'],
		)
	);
	foreach ( $list as &$a ) {
		$a['can_decide'] = 'pending' === $a['status'] && current_user_can( $a['capability'] );
	}
	return rest_ensure_response( $list );
}

/**
 * POST /admin/approvals/{id}
 */
function roh_hq_rest_decide( WP_REST_Request $req ) {
	$res = roh_decide_approval( (int) $req['id'], (string) $req['decision'], (string) $req['note'] );
	if ( is_wp_error( $res ) ) {
		return $res;
	}
	return rest_ensure_response( roh_hq_get_approval( (int) $req['id'] ) );
}
