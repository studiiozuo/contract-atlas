<?php
/**
 * roh-agent-hq integration tests (plain PHP, no PHPUnit).
 * Usage: php tests/php/hq/test-hq.php [/path/to/wordpress]   (or env ROH_WP_PATH)
 * Creates and removes its own tasks, runs, approvals, posts and users. Audit-log rows written by the
 * engine's append-only roh_audit() are intentionally left in place.
 */

$wp_path = $argv[1] ?? ( getenv( 'ROH_WP_PATH' ) ?: '/tmp/claude-0/s/544431445990/scratchpad/wp' );
$wp_path = rtrim( preg_replace( '#/wp-load\.php$#', '', $wp_path ), '/' );
if ( ! file_exists( $wp_path . '/wp-load.php' ) ) {
	fwrite( STDERR, "WordPress not found at {$wp_path}\n" );
	exit( 2 );
}
$_SERVER['REMOTE_ADDR'] = '198.51.100.7';
require $wp_path . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once ABSPATH . 'wp-admin/includes/user.php';
require_once dirname( __DIR__ ) . '/lib/assert.php';

if ( ! is_plugin_active( 'roh-agent-hq/roh-agent-hq.php' ) ) {
	$r = activate_plugin( 'roh-agent-hq/roh-agent-hq.php' );
	if ( is_wp_error( $r ) ) {
		fwrite( STDERR, 'Activation failed: ' . $r->get_error_message() . "\n" );
		exit( 1 );
	}
}
roh_hq_grant_capabilities();

global $wpdb;
$created = array( 'tasks' => array(), 'approvals' => array(), 'posts' => array(), 'users' => array() );
$prev    = array(
	'budget' => get_option( 'roh_creative_credit_budget', null ),
	'digest' => get_option( 'roh_hq_last_daily_digest_task', null ),
	'worker' => get_option( 'roh_hq_worker_last_run', null ),
);
delete_option( 'roh_creative_credit_budget' );

$admins = get_users( array( 'role' => 'administrator', 'number' => 1 ) );
$admin  = $admins[0]->ID;
$sub    = wp_insert_user( array( 'user_login' => 'roh_hq_sub_' . wp_generate_password( 5, false ), 'user_email' => 'hq-sub-' . wp_generate_password( 5, false ) . '@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
$pub    = wp_insert_user( array( 'user_login' => 'roh_hq_pub_' . wp_generate_password( 5, false ), 'user_email' => 'hq-pub-' . wp_generate_password( 5, false ) . '@example.test', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
get_userdata( $pub )->add_cap( 'roh_approve_publication' );
$created['users'] = array( $sub, $pub );

/** Track helpers. */
function hq_task( array $args ): int {
	global $created;
	$id = roh_hq_create_task( $args + array( 'created_by' => 0 ) );
	roh_assert( is_int( $id ), 'task created: ' . ( is_wp_error( $id ) ? $id->get_error_message() : '' ) );
	$created['tasks'][] = $id;
	return $id;
}
function hq_approval( string $type, string $title = 'Test approval', array $payload = array() ): int {
	global $created;
	$id = roh_request_approval( $type, $title, $payload, array( 'requested_by_agent' => 'commander' ) );
	roh_assert( $id > 0, 'approval created' );
	$created['approvals'][] = $id;
	return $id;
}
function hq_valid_result( array $over = array() ): array {
	return array_merge( array( 'summary' => 'Dossier drafted.', 'outputs' => array( array( 'type' => 'dossier', 'text' => 'x' ) ), 'citations' => array(), 'requires_approval' => array(), 'next_tasks' => array() ), $over );
}
function hq_run_internal( int $id ): string {
	$t = roh_hq_claim_task( $id, 'internal:test', 300, 'internal' );
	roh_assert( ! is_wp_error( $t ), 'claim internal' );
	return roh_hq_execute_internal_task( $t );
}

echo "roh-agent-hq\n";

roh_test(
	'migrations create the 4 HQ tables on SQLite and set roh_hq_db_version',
	function () use ( $wpdb ) {
		foreach ( array( 'tasks', 'runs', 'approvals', 'assets' ) as $t ) {
			$wpdb->get_var( 'SELECT COUNT(*) FROM ' . roh_hq_table( $t ) );
			roh_assert( '' === $wpdb->last_error, "table {$t}: {$wpdb->last_error}" );
		}
		roh_assert( (int) get_option( 'roh_hq_db_version' ) >= 1, 'db version' );
		roh_hq_migrate(); // Idempotent re-run.
		roh_assert( '' === $wpdb->last_error, 'idempotent migration' );
	}
);

roh_test(
	'registry has 12 agents with keys matching agents/*.md',
	function () {
		$agents = roh_hq_agents();
		roh_assert_same( 12, count( $agents ) );
		$dir = dirname( __DIR__, 3 ) . '/agents';
		foreach ( array_keys( $agents ) as $key ) {
			roh_assert( file_exists( "{$dir}/{$key}.md" ), "agents/{$key}.md exists" );
		}
	}
);

roh_test(
	'approval capability enforcement: subscriber denied, publication-only user denied on spend, admin approves',
	function () use ( $sub, $pub, $admin ) {
		$fired = array();
		$cb    = static function ( $id, $status ) use ( &$fired ) {
			$fired[] = array( $id, $status );
		};
		add_action( 'roh_approval_decided', $cb, 10, 2 );
		$id = hq_approval( 'creative_spend', 'Spend 10 credits' );
		wp_set_current_user( $sub );
		$r = roh_decide_approval( $id, 'approved' );
		roh_assert( is_wp_error( $r ) && 403 === $r->get_error_data()['status'], 'subscriber 403' );
		wp_set_current_user( $pub );
		roh_assert( is_wp_error( roh_decide_approval( $id, 'approved' ) ), 'publication approver cannot approve spend' );
		$pid = hq_approval( 'public_statement', 'Statement' );
		roh_assert_same( true, roh_decide_approval( $pid, 'rejected', 'not yet' ) );
		wp_set_current_user( $admin );
		roh_assert_same( true, roh_decide_approval( $id, 'approved', 'ok' ) );
		roh_assert_same( 'approved', roh_hq_get_approval( $id )['status'] );
		roh_assert_same( $admin, roh_hq_get_approval( $id )['decided_by'] );
		$again = roh_decide_approval( $id, 'rejected' );
		roh_assert( is_wp_error( $again ) && 409 === $again->get_error_data()['status'], 'cannot re-decide' );
		roh_assert( in_array( array( $id, 'approved' ), $fired, true ), 'roh_approval_decided fired' );
		roh_assert_same( 0, roh_request_approval( 'bogus_type', 'x', array() ), 'unknown type rejected' );
		remove_action( 'roh_approval_decided', $cb, 10 );
		wp_set_current_user( 0 );
	}
);

roh_test(
	'approval decisions are audited (engine roh_audit or fallback log)',
	function () use ( $wpdb, $admin ) {
		$id = hq_approval( 'milestone_transition', 'Audit check', array( 'milestone_key' => 'archive' ) );
		wp_set_current_user( $admin );
		roh_decide_approval( $id, 'rejected', 'audit test' );
		wp_set_current_user( 0 );
		if ( function_exists( 'roh_audit' ) ) {
			$n = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->prefix}roh_audit_log WHERE action = %s AND object_id = %s", 'approval_rejected', (string) $id ) );
		} else {
			$n = count( array_filter( roh_hq_audit_fallback_entries(), static fn( $e ) => 'approval_rejected' === $e['action'] && (string) $id === $e['object_id'] ) );
		}
		roh_assert_same( 1, $n, 'audit entry' );
	}
);

roh_test(
	'claude_code task lifecycle: queued → claimed → completed with run recorded',
	function () {
		$id = hq_task( array( 'agent_key' => 'archivist', 'type' => 'research_dossier', 'title' => 'Dossier 001', 'input' => array( 'expedition_id' => '001' ) ) );
		$t  = roh_hq_get_task( $id );
		roh_assert_same( 'queued', $t['status'] );
		roh_assert_same( 'claude_code', $t['executor'] );
		roh_assert( is_wp_error( roh_hq_claim_task( $id, 'w1', 300, 'internal' ) ), 'internal worker cannot claim claude_code' );
		$c = roh_hq_claim_task( $id, 'worker-A', 300, 'claude_code' );
		roh_assert_same( 'claimed', $c['status'] );
		roh_assert_same( 1, $c['attempts'] );
		roh_assert( is_wp_error( roh_hq_claim_task( $id, 'worker-B', 300, 'claude_code' ) ), 'double claim refused' );
		roh_assert( is_wp_error( roh_hq_complete_external_task( $id, 'worker-B', array( 'result' => hq_valid_result() ) ) ), 'non-claimant cannot complete' );
		$done = roh_hq_complete_external_task( $id, 'worker-A', array( 'result' => hq_valid_result(), 'tokens' => 1234, 'cost_minor' => 5 ) );
		roh_assert_same( 'completed', $done['status'] );
		roh_assert( null !== $done['completed_at'], 'completed_at' );
		$runs = roh_hq_get_runs( array( 'task_id' => $id ) );
		roh_assert_same( 'completed', $runs[0]['status'] );
		roh_assert_same( '1234', (string) $runs[0]['tokens'] );
	}
);

roh_test(
	'invalid results retry, then fail after 3 attempts',
	function () {
		$id = hq_task( array( 'agent_key' => 'director', 'type' => 'shot_list' ) );
		for ( $i = 1; $i <= 3; $i++ ) {
			$c = roh_hq_claim_task( $id, 'worker-A', 300, 'claude_code' );
			roh_assert( ! is_wp_error( $c ), "claim attempt {$i}" );
			$r = roh_hq_complete_external_task( $id, 'worker-A', array( 'result' => array( 'summary' => '', 'outputs' => 'nope' ) ) );
			roh_assert( is_wp_error( $r ) && 422 === $r->get_error_data()['status'], 'schema rejected' );
			roh_assert_same( 3 === $i ? 'failed' : 'queued', roh_hq_get_task( $id )['status'], "after attempt {$i}" );
		}
		roh_assert( is_wp_error( roh_hq_claim_task( $id, 'worker-A', 300, 'claude_code' ) ), 'failed task not claimable' );
		roh_assert( false !== strpos( (string) roh_hq_get_task( $id )['error'], 'summary' ), 'error recorded' );
	}
);

roh_test(
	'claim lease expiry re-queues the task and blocks the stale worker',
	function () {
		global $wpdb;
		$id = hq_task( array( 'agent_key' => 'explorer', 'type' => 'travel_research' ) );
		roh_hq_claim_task( $id, 'worker-slow', 300, 'claude_code' );
		$wpdb->update( roh_hq_table( 'tasks' ), array( 'claim_expires_at' => roh_hq_now( -60 ) ), array( 'id' => $id ) );
		$r = roh_hq_complete_external_task( $id, 'worker-slow', array( 'result' => hq_valid_result() ) );
		roh_assert( is_wp_error( $r ) && 'roh_lease_expired' === $r->get_error_code(), 'stale completion refused' );
		$t = roh_hq_get_task( $id );
		roh_assert_same( 'queued', $t['status'] );
		roh_assert_same( '', $t['claimed_by'] );
		roh_assert( false !== strpos( (string) $t['error'], 'Lease expired' ), 'lease error recorded' );
		roh_assert_same( 'failed', roh_hq_get_runs( array( 'task_id' => $id ) )[0]['status'], 'run closed' );
		$c = roh_hq_claim_task( $id, 'worker-fast', 300, 'claude_code' );
		roh_assert_same( 2, $c['attempts'] );
		roh_assert_same( 'completed', roh_hq_complete_external_task( $id, 'worker-fast', array( 'result' => hq_valid_result() ) )['status'] );
	}
);

roh_test(
	'external result with requires_approval → needs_approval; rejection cancels the task',
	function () use ( $admin ) {
		global $created;
		$id = hq_task( array( 'agent_key' => 'artisan-scout', 'type' => 'outreach_draft' ) );
		roh_hq_claim_task( $id, 'worker-A', 300, 'claude_code' );
		$t = roh_hq_complete_external_task( $id, 'worker-A', array( 'result' => hq_valid_result( array( 'requires_approval' => array( array( 'type' => 'supplier_outreach', 'title' => 'Send draft to workshop X', 'payload' => array( 'draft' => 'Hello' ) ) ) ) ) ) );
		roh_assert_same( 'needs_approval', $t['status'] );
		$aid                    = $t['result']['approval_ids'][0];
		$created['approvals'][] = $aid;
		roh_assert_same( 'supplier_outreach', roh_hq_get_approval( $aid )['type'] );
		wp_set_current_user( $admin );
		roh_decide_approval( $aid, 'rejected', 'no' );
		wp_set_current_user( 0 );
		roh_assert_same( 'cancelled', roh_hq_get_task( $id )['status'] );
	}
);

roh_test(
	'internal executors produce completed runs (treasurer, merchant, commander)',
	function () {
		foreach ( array( array( 'treasurer', 'reconcile' ), array( 'merchant', 'inventory_report' ), array( 'commander', 'daily_queue' ) ) as $p ) {
			$id = hq_task( array( 'agent_key' => $p[0], 'type' => $p[1] ) );
			roh_assert_same( 'internal', roh_hq_get_task( $id )['executor'] );
			roh_assert_same( 'completed', hq_run_internal( $id ), "{$p[0]}.{$p[1]}" );
			$run = roh_hq_get_runs( array( 'task_id' => $id ) )[0];
			roh_assert_same( 'completed', $run['status'] );
			roh_assert( '' !== (string) $run['output_preview'], 'preview' );
		}
		$m = roh_hq_get_tasks( array( 'agent_key' => 'merchant', 'status' => 'completed', 'limit' => 1 ) )[0];
		if ( ! class_exists( 'WooCommerce' ) ) {
			roh_assert( false !== strpos( $m['result']['summary'], 'WooCommerce not active' ), 'woo state honest' );
		}
		$tr = roh_hq_get_tasks( array( 'agent_key' => 'treasurer', 'status' => 'completed', 'limit' => 1 ) )[0];
		if ( function_exists( 'roh_get_funding_summary' ) ) {
			roh_assert_same( 'funding_reconciliation', $tr['result']['outputs'][0]['type'] );
		}
		$digest_task = roh_hq_get_tasks( array( 'agent_key' => 'commander', 'status' => 'completed', 'limit' => 1 ) )[0];
		$run         = roh_hq_get_runs( array( 'task_id' => $digest_task['id'] ) )[0];
		roh_assert( is_array( json_decode( $run['log'], true )['open_tasks_per_agent'] ?? null ), 'digest stored on run log' );
	}
);

roh_test(
	'compliance.scan_claims flags "guaranteed returns" / "investment", ignores negated disclaimers',
	function () {
		global $created;
		$bad  = wp_insert_post( array( 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => 'HQ test risky', 'post_content' => 'Buy now: a smart investment with guaranteed returns. Limited time only! <div class="countdown"></div>' ) );
		$good = wp_insert_post( array( 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => 'HQ test honest', 'post_content' => 'Stamps are not investments and carry no profit share. AI-generated concept — not documentary footage.' ) );
		$ai   = wp_insert_post( array( 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => 'HQ test ai', 'post_content' => 'Watch our documentary footage, created with Higgsfield AI-generated video.' ) );
		$created['posts'] = array_merge( $created['posts'], array( $bad, $good, $ai ) );
		$id = hq_task( array( 'agent_key' => 'compliance-guardian', 'type' => 'scan_claims', 'input' => array( 'post_ids' => array( $bad, $good, $ai ) ) ) );
		roh_assert_same( 'completed', hq_run_internal( $id ) );
		$out   = roh_hq_get_task( $id )['result']['outputs'][0];
		$rules = array();
		foreach ( $out['findings'] as $f ) {
			$rules[ $f['post_id'] ][] = $f['rule'];
		}
		roh_assert_same( 3, $out['scanned'] );
		foreach ( array( 'investment', 'returns', 'guaranteed', 'limited_time' ) as $r ) {
			roh_assert( in_array( $r, $rules[ $bad ] ?? array(), true ), "flags {$r}" );
		}
		$lt = array_values( array_filter( $out['findings'], static fn( $f ) => 'limited_time' === $f['rule'] ) )[0];
		roh_assert_same( 'high', $lt['severity'], 'countdown escalates' );
		roh_assert( empty( $rules[ $good ] ), 'honest disclaimer not flagged: ' . implode( ',', $rules[ $good ] ?? array() ) );
		roh_assert( in_array( 'ai_as_documentary', $rules[ $ai ] ?? array(), true ), 'AI as documentary flagged' );
	}
);

roh_test(
	'creative-studio.cost_estimate never generates; unknown balance → creative_spend approval → approve completes task',
	function () use ( $admin ) {
		global $created;
		$id = hq_task( array( 'agent_key' => 'creative-studio', 'type' => 'cost_estimate', 'input' => array( 'collection' => 'clay-and-fire', 'items' => array( array( 'label' => 'mockup', 'kind' => 'image', 'credit_cost' => 4 ), array( 'label' => 'teaser', 'kind' => 'video', 'credit_cost' => 40 ) ) ) ) );
		roh_assert_same( 'needs_approval', hq_run_internal( $id ) );
		$t   = roh_hq_get_task( $id );
		$aid = $t['result']['approval_ids'][0];
		$created['approvals'][] = $aid;
		roh_assert_same( 'creative_spend', roh_hq_get_approval( $aid )['type'] );
		roh_assert_same( false, $t['result']['outputs'][0]['generation_called'] );
		wp_set_current_user( $admin );
		roh_decide_approval( $aid, 'approved' );
		wp_set_current_user( 0 );
		roh_assert_same( 'completed', roh_hq_get_task( $id )['status'] );

		update_option( 'roh_creative_credit_budget', '1000', false );
		$id2 = hq_task( array( 'agent_key' => 'creative-studio', 'type' => 'cost_estimate', 'input' => array( 'collection' => 'clay-and-fire', 'credits_balance' => 500, 'items' => array( array( 'label' => 'a', 'credit_cost' => 10 ) ) ) ) );
		roh_assert_same( 'completed', hq_run_internal( $id2 ), 'within budget + known balance completes without approval' );
		$id3 = hq_task( array( 'agent_key' => 'creative-studio', 'type' => 'cost_estimate', 'input' => array( 'items' => array( array( 'label' => 'bad', 'credit_cost' => -1 ) ) ) ) );
		roh_assert_same( 'queued', hq_run_internal( $id3 ), 'bad input fails attempt and requeues' );
		delete_option( 'roh_creative_credit_budget' );
	}
);

roh_test(
	'creative-studio claude_code result registers assets (path-validated, AI disclosure kept)',
	function () use ( $wpdb ) {
		global $created;
		$id = hq_task( array( 'agent_key' => 'creative-studio', 'type' => 'generate_mockups', 'executor' => 'claude_code' ) );
		roh_hq_claim_task( $id, 'worker-A', 300, 'claude_code' );
		$res = hq_valid_result(
			array(
				'outputs' => array(
					array( 'type' => 'asset', 'path' => '/roh-assets/clay-and-fire/image/hq-test-mockup.png', 'kind' => 'image', 'generation_model' => 'test-model', 'generation_prompt' => 'p', 'credit_cost' => 3, 'ai_disclosure' => 'ai_generated' ),
					array( 'type' => 'asset', 'path' => '/etc/../passwd', 'kind' => 'image' ),
				),
			)
		);
		roh_assert_same( 'completed', roh_hq_complete_external_task( $id, 'worker-A', array( 'result' => $res ) )['status'] );
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . roh_hq_table( 'assets' ) . ' WHERE generation_model = %s', 'test-model' ), ARRAY_A );
		roh_assert_same( 1, count( $rows ), 'only the valid path registered' );
		roh_assert_same( 'ai_generated', $rows[0]['ai_disclosure'] );
		roh_assert_same( 'pending', $rows[0]['approval_status'], 'no approved spend linked' );
		$wpdb->delete( roh_hq_table( 'assets' ), array( 'generation_model' => 'test-model' ) );
	}
);

roh_test(
	'worker tick processes queued internal tasks (batch-limited)',
	function () {
		$foreign = roh_hq_get_tasks( array( 'status' => 'queued', 'executor' => 'internal', 'limit' => 500 ) );
		$mine    = array_intersect( wp_list_pluck( $foreign, 'id' ), $GLOBALS['created']['tasks'] );
		foreach ( $mine as $own ) {
			roh_hq_cancel_task( (int) $own ); // Our own leftover (the bad-input task).
		}
		if ( count( $foreign ) - count( $mine ) > 0 ) {
			echo "      (skipped: foreign queued tasks present)\n";
			return;
		}
		$a = hq_task( array( 'agent_key' => 'commander', 'type' => 'daily_queue' ) );
		$b = hq_task( array( 'agent_key' => 'merchant', 'type' => 'inventory_report' ) );
		delete_transient( 'roh_hq_worker_lock' );
		$s = roh_hq_worker_tick( 1 );
		roh_assert_same( 1, count( $s['processed'] ), 'batch size honoured' );
		$s = roh_hq_worker_tick( 5 );
		roh_assert_same( 'completed', roh_hq_get_task( $a )['status'] );
		roh_assert_same( 'completed', roh_hq_get_task( $b )['status'] );
		roh_assert( false !== wp_next_scheduled( ROH_HQ_WORKER_HOOK ) || roh_hq_has_action_scheduler(), 'worker scheduled' );
	}
);

roh_test(
	'REST: anonymous and subscriber are denied; admin can read roster and create tasks',
	function () use ( $sub, $admin ) {
		global $created;
		$routes = array(
			array( 'GET', '/roh/v1/admin/agents', array() ),
			array( 'GET', '/roh/v1/admin/tasks', array() ),
			array( 'POST', '/roh/v1/admin/tasks', array( 'agent_key' => 'archivist', 'type' => 'x' ) ),
			array( 'POST', '/roh/v1/admin/tasks/1/claim', array( 'worker_id' => 'abc' ) ),
			array( 'POST', '/roh/v1/admin/tasks/1/complete', array( 'worker_id' => 'abc' ) ),
			array( 'GET', '/roh/v1/admin/approvals', array() ),
			array( 'POST', '/roh/v1/admin/approvals/1', array( 'decision' => 'approved' ) ),
			array( 'POST', '/roh/v1/admin/worker/run', array() ),
		);
		foreach ( array( 0 => 401, $sub => 403 ) as $user => $expect ) {
			wp_set_current_user( $user );
			foreach ( $routes as $r ) {
				$req = new WP_REST_Request( $r[0], $r[1] );
				foreach ( $r[2] as $k => $v ) {
					$req->set_param( $k, $v );
				}
				roh_assert_same( $expect, rest_do_request( $req )->get_status(), "user {$user} {$r[0]} {$r[1]}" );
			}
		}
		wp_set_current_user( $admin );
		$res = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/admin/agents' ) );
		roh_assert_same( 200, $res->get_status() );
		roh_assert_same( 12, count( $res->get_data()['agents'] ) );
		roh_assert( isset( $res->get_data()['levels']['current'] ), 'levels present' );
		$req = new WP_REST_Request( 'POST', '/roh/v1/admin/tasks' );
		$req->set_body_params( array( 'agent_key' => 'distributor', 'type' => 'content_calendar', 'title' => 'Calendar', 'input' => array( 'expedition_id' => '002' ) ) );
		$res = rest_do_request( $req );
		roh_assert_same( 201, $res->get_status() );
		$created['tasks'][] = $res->get_data()['id'];
		$req = new WP_REST_Request( 'POST', '/roh/v1/admin/tasks/' . $res->get_data()['id'] . '/claim' );
		$req->set_param( 'worker_id', 'rest-worker' );
		roh_assert_same( 200, rest_do_request( $req )->get_status() );
		$req = new WP_REST_Request( 'POST', '/roh/v1/admin/tasks/' . $res->get_data()['id'] . '/complete' );
		$req->set_body_params( array( 'worker_id' => 'rest-worker', 'result' => hq_valid_result() ) );
		$done = rest_do_request( $req );
		roh_assert_same( 200, $done->get_status() );
		roh_assert_same( 'completed', $done->get_data()['status'] );
		$bad = new WP_REST_Request( 'POST', '/roh/v1/admin/tasks' );
		$bad->set_body_params( array( 'agent_key' => 'nobody', 'type' => 'x' ) );
		roh_assert_same( 400, rest_do_request( $bad )->get_status(), 'unknown agent rejected by args validation' );
		wp_set_current_user( 0 );
	}
);

roh_test(
	'HQ levels: default L1, locked levels listed with criteria; demo data never counts',
	function () {
		$l = roh_hq_levels();
		roh_assert_same( 5, count( $l['levels'] ) );
		roh_assert( $l['current'] >= 1, 'current' );
		if ( $l['facts']['demo_mode'] ) {
			roh_assert_same( false, $l['facts']['milestone_started'], 'demo milestones ignored' );
		}
		$f = static fn( $facts ) => array_merge( $facts, array( 'milestone_started' => true, 'production_approved' => false ) );
		add_filter( 'roh_hq_level_facts', $f );
		roh_assert_same( 2, roh_hq_levels()['current'] );
		remove_filter( 'roh_hq_level_facts', $f );
	}
);

roh_test(
	'admin floor page renders 12 desks; idle desks are not shown as working',
	function () use ( $admin ) {
		wp_set_current_user( $admin );
		require_once ABSPATH . 'wp-admin/includes/template.php'; // submit_button() etc. (not loaded in CLI).
		if ( ! function_exists( 'roh_hq_page_floor' ) ) {
			require_once ROH_HQ_DIR . 'admin/admin.php';
		}
		ob_start();
		roh_hq_page_floor();
		$html = ob_get_clean();
		roh_assert_same( 12, substr_count( $html, 'class="roh-hq-desk ' ) );
		$working = 0;
		foreach ( roh_hq_agent_roster() as $a ) {
			$working += 'working' === $a['state'] ? 1 : 0;
		}
		roh_assert_same( $working, substr_count( $html, 'roh-hq-desk is-working' ) );
		foreach ( array( 'roh_hq_page_creative', 'roh_hq_page_documentary', 'roh_hq_page_artisans', 'roh_hq_page_radar', 'roh_hq_page_finance', 'roh_hq_page_merch', 'roh_hq_page_command', 'roh_hq_page_approvals', 'roh_hq_page_tasks' ) as $page ) {
			ob_start();
			$page();
			roh_assert( strlen( ob_get_clean() ) > 50, "{$page} renders" );
		}
		ob_start();
		roh_hq_page_creative();
		roh_assert( false !== strpos( ob_get_clean(), 'not connected from WordPress' ), 'honest Higgsfield state' );
		wp_set_current_user( 0 );
	}
);

// Cleanup.
$ids = array_values( array_unique( array_filter( array_map( 'intval', $created['tasks'] ) ) ) );
foreach ( $ids as $id ) {
	$wpdb->delete( roh_hq_table( 'runs' ), array( 'task_id' => $id ), array( '%d' ) );
	$wpdb->delete( roh_hq_table( 'tasks' ), array( 'id' => $id ), array( '%d' ) );
}
foreach ( array_unique( $created['approvals'] ) as $id ) {
	$wpdb->delete( roh_hq_table( 'approvals' ), array( 'id' => (int) $id ), array( '%d' ) );
}
foreach ( $created['posts'] as $p ) {
	wp_delete_post( $p, true );
}
foreach ( $created['users'] as $u ) {
	wp_delete_user( $u );
}
foreach ( array( 'budget' => 'roh_creative_credit_budget', 'digest' => 'roh_hq_last_daily_digest_task', 'worker' => 'roh_hq_worker_last_run' ) as $k => $opt ) {
	null === $prev[ $k ] ? delete_option( $opt ) : update_option( $opt, $prev[ $k ], false );
}
delete_transient( 'roh_hq_worker_lock' );

roh_test_summary();
