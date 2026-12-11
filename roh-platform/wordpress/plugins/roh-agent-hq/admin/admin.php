<?php
/**
 * wp-admin: "ROH Expedition HQ".
 *
 * Every page shows real data or an explicit empty / "not connected" state.
 * All form posts go through admin-post.php with nonces and server-side capability checks.
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', 'roh_hq_admin_menu' );
add_action( 'admin_enqueue_scripts', 'roh_hq_admin_assets' );
add_action( 'admin_post_roh_hq_decide', 'roh_hq_handle_decide' );
add_action( 'admin_post_roh_hq_create_task', 'roh_hq_handle_create_task' );
add_action( 'admin_post_roh_hq_run_worker', 'roh_hq_handle_run_worker' );
add_action( 'admin_post_roh_hq_cancel_task', 'roh_hq_handle_cancel_task' );
add_action( 'admin_post_roh_hq_save_budget', 'roh_hq_handle_save_budget' );

/**
 * Module pages: slug => [title, renderer].
 */
function roh_hq_admin_pages(): array {
	return array(
		'roh-hq'             => array( 'HQ Floor', 'roh_hq_page_floor' ),
		'roh-hq-command'     => array( 'Global Command', 'roh_hq_page_command' ),
		'roh-hq-approvals'   => array( 'Approval Center', 'roh_hq_page_approvals' ),
		'roh-hq-tasks'       => array( 'Task Queue', 'roh_hq_page_tasks' ),
		'roh-hq-radar'       => array( 'Expedition Radar', 'roh_hq_page_radar' ),
		'roh-hq-merch'       => array( 'Merchandise Intelligence', 'roh_hq_page_merch' ),
		'roh-hq-creative'    => array( 'Creative Studio', 'roh_hq_page_creative' ),
		'roh-hq-artisans'    => array( 'Artisan CRM', 'roh_hq_page_artisans' ),
		'roh-hq-documentary' => array( 'Documentary Pipeline', 'roh_hq_page_documentary' ),
		'roh-hq-finance'     => array( 'Financial Command', 'roh_hq_page_finance' ),
	);
}

/**
 * Menu.
 */
function roh_hq_admin_menu(): void {
	add_menu_page( 'ROH Expedition HQ', 'ROH Expedition HQ', 'roh_view_dashboard', 'roh-hq', static fn() => roh_hq_render_page( 'roh-hq' ), 'dashicons-building', 4 );
	foreach ( roh_hq_admin_pages() as $slug => $page ) {
		// The first submenu shares the top-level slug; its callback is already hooked by add_menu_page.
		add_submenu_page( 'roh-hq', $page[0] . ' — ROH HQ', $page[0], 'roh_view_dashboard', $slug, 'roh-hq' === $slug ? '' : static fn() => roh_hq_render_page( $slug ) );
	}
}

/**
 * Assets on HQ pages only.
 */
function roh_hq_admin_assets( $hook ): void {
	$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	if ( ! isset( roh_hq_admin_pages()[ $page ] ) ) {
		return;
	}
	wp_enqueue_style( 'roh-hq', ROH_HQ_URL . 'assets/css/hq.css', array(), ROH_HQ_VERSION );
	if ( 'roh-hq' === $page ) {
		wp_enqueue_script( 'roh-hq', ROH_HQ_URL . 'assets/js/hq.js', array(), ROH_HQ_VERSION, true );
		wp_localize_script(
			'roh-hq',
			'ROHHQ',
			array(
				'root'  => esc_url_raw( rest_url( 'roh/v1/admin/' ) ),
				'nonce' => wp_create_nonce( 'wp_rest' ),
				'urls'  => array(
					'tasks'     => admin_url( 'admin.php?page=roh-hq-tasks' ),
					'approvals' => admin_url( 'admin.php?page=roh-hq-approvals' ),
				),
			)
		);
	}
}

/**
 * Format minor units.
 */
function roh_hq_money( int $minor, string $currency = 'USD' ): string {
	if ( function_exists( 'roh_format_money' ) ) {
		return roh_format_money( $minor, $currency );
	}
	return $currency . ' ' . number_format( $minor / 100, 2 );
}

/**
 * Page wrapper with module nav, notices and capability check.
 */
function roh_hq_render_page( string $slug ): void {
	if ( ! current_user_can( 'roh_view_dashboard' ) ) {
		wp_die( esc_html__( 'You do not have permission to view the HQ.', 'roh-agent-hq' ), 403 );
	}
	$pages = roh_hq_admin_pages();
	echo '<div class="wrap roh-hq">';
	echo '<h1 class="roh-hq-title"><span>ROH</span> EXPEDITION HQ — ' . esc_html( strtoupper( $pages[ $slug ][0] ) ) . '</h1>';
	echo '<nav class="roh-hq-nav" aria-label="HQ modules">';
	foreach ( $pages as $s => $p ) {
		printf( '<a href="%s" class="%s">%s</a>', esc_url( admin_url( 'admin.php?page=' . $s ) ), $s === $slug ? 'is-current' : '', esc_html( $p[0] ) );
	}
	echo '</nav>';
	roh_hq_admin_notice();
	call_user_func( $pages[ $slug ][1] );
	echo '</div>';
}

/**
 * Show a result notice from a redirect.
 */
function roh_hq_admin_notice(): void {
	// phpcs:disable WordPress.Security.NonceVerification.Recommended
	if ( empty( $_GET['roh_msg'] ) ) {
		return;
	}
	$msg  = sanitize_text_field( wp_unslash( $_GET['roh_msg'] ) );
	$type = ( isset( $_GET['roh_err'] ) && '1' === $_GET['roh_err'] ) ? 'error' : 'success';
	// phpcs:enable
	printf( '<div class="notice notice-%s is-dismissible"><p>%s</p></div>', esc_attr( $type ), esc_html( $msg ) );
}

/**
 * Redirect back with a message.
 */
function roh_hq_redirect( string $page, string $msg, bool $error = false ): void {
	wp_safe_redirect(
		add_query_arg(
			array(
				'page'    => $page,
				'roh_msg' => rawurlencode( $msg ),
				'roh_err' => $error ? '1' : '0',
			),
			admin_url( 'admin.php' )
		)
	);
	exit;
}

/* ------------------------------------------------------------------------ */
/* Form handlers                                                             */
/* ------------------------------------------------------------------------ */

/**
 * Approve / reject.
 */
function roh_hq_handle_decide(): void {
	$id = isset( $_POST['approval_id'] ) ? absint( $_POST['approval_id'] ) : 0;
	check_admin_referer( 'roh_hq_decide_' . $id );
	if ( ! is_user_logged_in() ) {
		wp_die( '', 403 );
	}
	$decision = isset( $_POST['decision'] ) ? sanitize_key( wp_unslash( $_POST['decision'] ) ) : '';
	$note     = isset( $_POST['note'] ) ? sanitize_textarea_field( wp_unslash( $_POST['note'] ) ) : '';
	$res      = roh_decide_approval( $id, $decision, $note ); // Capability is enforced per type inside.
	if ( is_wp_error( $res ) ) {
		roh_hq_redirect( 'roh-hq-approvals', $res->get_error_message(), true );
	}
	roh_hq_redirect( 'roh-hq-approvals', sprintf( 'Approval #%d %s.', $id, $decision ) );
}

/**
 * Create task.
 */
function roh_hq_handle_create_task(): void {
	check_admin_referer( 'roh_hq_create_task' );
	if ( ! current_user_can( 'roh_manage_agents' ) ) {
		wp_die( esc_html__( 'You cannot create tasks.', 'roh-agent-hq' ), 403 );
	}
	$input_raw = isset( $_POST['input'] ) ? trim( (string) wp_unslash( $_POST['input'] ) ) : ''; // Decoded + validated as JSON below; never output raw.
	$input     = array();
	if ( '' !== $input_raw ) {
		$input = json_decode( $input_raw, true );
		if ( ! is_array( $input ) ) {
			roh_hq_redirect( 'roh-hq-tasks', 'Input must be a JSON object.', true );
		}
	}
	$id = roh_hq_create_task(
		array(
			'agent_key' => isset( $_POST['agent_key'] ) ? sanitize_key( wp_unslash( $_POST['agent_key'] ) ) : '',
			'type'      => isset( $_POST['type'] ) ? sanitize_text_field( wp_unslash( $_POST['type'] ) ) : '',
			'title'     => isset( $_POST['title'] ) ? sanitize_text_field( wp_unslash( $_POST['title'] ) ) : '',
			'priority'  => isset( $_POST['priority'] ) ? absint( $_POST['priority'] ) : 50,
			'executor'  => isset( $_POST['executor'] ) ? sanitize_key( wp_unslash( $_POST['executor'] ) ) : '',
			'input'     => $input,
		)
	);
	if ( is_wp_error( $id ) ) {
		roh_hq_redirect( 'roh-hq-tasks', $id->get_error_message(), true );
	}
	roh_hq_redirect( 'roh-hq-tasks', sprintf( 'Task #%d queued.', $id ) );
}

/**
 * Run worker now.
 */
function roh_hq_handle_run_worker(): void {
	check_admin_referer( 'roh_hq_run_worker' );
	if ( ! current_user_can( 'roh_manage_agents' ) ) {
		wp_die( esc_html__( 'You cannot run the worker.', 'roh-agent-hq' ), 403 );
	}
	$s = roh_hq_worker_tick();
	if ( isset( $s['skipped'] ) ) {
		roh_hq_redirect( 'roh-hq-tasks', 'Worker skipped: ' . $s['skipped'], true );
	}
	roh_hq_redirect( 'roh-hq-tasks', sprintf( 'Worker ran: %d task(s) processed, %d lease(s) released, %d approval(s) expired.', count( $s['processed'] ), $s['released_leases'], $s['expired_approvals'] ) );
}

/**
 * Cancel task.
 */
function roh_hq_handle_cancel_task(): void {
	$id = isset( $_POST['task_id'] ) ? absint( $_POST['task_id'] ) : 0;
	check_admin_referer( 'roh_hq_cancel_task_' . $id );
	if ( ! current_user_can( 'roh_manage_agents' ) ) {
		wp_die( esc_html__( 'You cannot cancel tasks.', 'roh-agent-hq' ), 403 );
	}
	$ok = roh_hq_cancel_task( $id );
	roh_hq_redirect( 'roh-hq-tasks', $ok ? "Task #{$id} cancelled." : "Task #{$id} could not be cancelled.", ! $ok );
}

/**
 * Save the creative credit budget.
 */
function roh_hq_handle_save_budget(): void {
	check_admin_referer( 'roh_hq_save_budget' );
	if ( ! current_user_can( 'roh_approve_expenses' ) ) {
		wp_die( esc_html__( 'You cannot change budgets.', 'roh-agent-hq' ), 403 );
	}
	$raw = isset( $_POST['budget'] ) ? sanitize_text_field( wp_unslash( $_POST['budget'] ) ) : '';
	if ( '' === $raw ) {
		delete_option( 'roh_creative_credit_budget' );
	} elseif ( is_numeric( $raw ) && $raw >= 0 ) {
		update_option( 'roh_creative_credit_budget', (string) (float) $raw, false );
	} else {
		roh_hq_redirect( 'roh-hq-creative', 'Budget must be a non-negative number.', true );
	}
	roh_hq_audit( 'creative_budget_set', 'option', 'roh_creative_credit_budget', array( 'value' => $raw ) );
	roh_hq_redirect( 'roh-hq-creative', 'Creative credit budget saved.' );
}

/* ------------------------------------------------------------------------ */
/* Pages                                                                     */
/* ------------------------------------------------------------------------ */

/**
 * Level strip.
 */
function roh_hq_render_levels( array $levels ): void {
	echo '<section class="roh-hq-levels" aria-label="HQ levels"><ol>';
	foreach ( $levels['levels'] as $l ) {
		printf(
			'<li class="%s"><span class="roh-hq-level-no">L%d</span> <strong>%s</strong><small>%s%s</small></li>',
			$l['unlocked'] ? 'is-unlocked' : 'is-locked',
			(int) $l['level'],
			esc_html( $l['name'] ),
			$l['unlocked'] ? '' : 'LOCKED — ',
			esc_html( $l['criteria'] )
		);
	}
	echo '</ol>';
	if ( $levels['note'] ) {
		echo '<p class="roh-hq-note">' . esc_html( $levels['note'] ) . '</p>';
	}
	echo '</section>';
}

/**
 * Isometric-ish desk position for index 0..11 (4 columns × 3 rows).
 *
 * @return array{0:int,1:int}
 */
function roh_hq_desk_position( int $i ): array {
	$col = $i % 4;
	$row = intdiv( $i, 4 );
	return array( 70 + $col * 270 + $row * 40, 150 + $row * 175 );
}

/**
 * HQ floor plan (inline SVG). States come from real task data; idle desks are drawn idle.
 */
function roh_hq_page_floor(): void {
	if ( ! current_user_can( 'roh_view_dashboard' ) ) {
		wp_die( '', 403 );
	}
	$roster = roh_hq_agent_roster();
	$levels = roh_hq_levels();
	roh_hq_render_levels( $levels );

	echo '<div class="roh-hq-floor-wrap"><svg class="roh-hq-floor" viewBox="0 0 1220 700" role="group" aria-label="HQ floor plan: 12 agent desks">';
	echo '<defs><pattern id="roh-hq-tiles" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#8D7653" stroke-opacity=".25"/></pattern></defs>';
	echo '<polygon class="roh-hq-floorplate" points="40,90 1120,90 1190,660 110,660"/>';
	echo '<polygon points="40,90 1120,90 1190,660 110,660" fill="url(#roh-hq-tiles)"/>';
	echo '<polyline class="roh-hq-wall" points="40,90 40,40 1120,40 1120,90"/>';
	echo '<text class="roh-hq-sign" x="580" y="72" text-anchor="middle">' . esc_html( 'L' . $levels['current'] . ' · ' . $levels['name'] ) . '</text>';
	// Archive shelves along the back wall.
	for ( $s = 0; $s < 8; $s++ ) {
		$x = 70 + $s * 130;
		echo '<rect class="roh-hq-shelf" x="' . (int) $x . '" y="96" width="100" height="16" rx="2"/>';
	}
	foreach ( $roster as $i => $a ) {
		list( $x, $y ) = roh_hq_desk_position( $i );
		$state         = $a['state'];
		$label         = sprintf( '%s %s — %s. Queue %d.', $a['number'], $a['name'], strtoupper( $state ), $a['queue_length'] );
		echo '<g class="roh-hq-desk is-' . esc_attr( $state ) . '" data-agent="' . esc_attr( $a['key'] ) . '" tabindex="0" role="button" aria-label="' . esc_attr( $label ) . '" transform="translate(' . (int) $x . ',' . (int) $y . ')">';
		echo '<title>' . esc_html( $label ) . '</title>';
		echo '<rect class="roh-hq-hit" x="-12" y="0" width="240" height="175"/>';
		echo '<polygon class="roh-hq-rug" points="-10,95 200,95 225,135 15,135"/>';
		echo '<polygon class="roh-hq-desktop" points="10,40 190,40 205,70 25,70"/>';
		echo '<polygon class="roh-hq-deskfront" points="25,70 205,70 205,88 25,88"/>';
		echo '<polygon class="roh-hq-deskside" points="10,40 25,70 25,88 10,58"/>';
		echo '<rect class="roh-hq-monitor" x="80" y="6" width="54" height="34" rx="2"/>';
		echo '<rect class="roh-hq-screen" x="84" y="10" width="46" height="26"/>';
		echo '<rect class="roh-hq-stand" x="103" y="40" width="8" height="6"/>';
		echo '<circle class="roh-hq-lamp" cx="170" cy="30" r="7"/>';
		echo '<ellipse class="roh-hq-chair" cx="115" cy="112" rx="20" ry="10"/>';
		echo '<text class="roh-hq-deskno" x="18" y="30">' . esc_html( $a['number'] ) . '</text>';
		echo '<text class="roh-hq-deskname" x="115" y="152" text-anchor="middle">' . esc_html( $a['name'] ) . '</text>';
		echo '<text class="roh-hq-deskstate" x="115" y="168" text-anchor="middle">' . esc_html( strtoupper( $state ) . ( $a['queue_length'] ? ' · ' . $a['queue_length'] . ' QUEUED' : '' ) ) . '</text>';
		echo '</g>';
	}
	echo '</svg>';
	echo '<aside class="roh-hq-panel" id="roh-hq-panel" aria-live="polite" hidden><button type="button" class="roh-hq-panel-close" aria-label="Close">×</button><div class="roh-hq-panel-body"></div></aside>';
	echo '</div>';
	echo '<p class="roh-hq-note">Desks show WORKING only when a task is claimed or running. Idle desks have no queued work in progress. Click a desk for its activity panel. <button type="button" class="button" id="roh-hq-refresh">Refresh</button></p>';
	// Server-rendered fallback data for no-JS + initial paint.
	echo '<script type="application/json" id="roh-hq-initial">' . wp_json_encode( array( 'agents' => $roster ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . '</script>';
}

/**
 * Global Command.
 */
function roh_hq_page_command(): void {
	$levels  = roh_hq_levels();
	$roster  = roh_hq_agent_roster();
	$pending = roh_hq_get_approvals( array( 'status' => 'pending', 'limit' => 500 ) );
	$last    = get_option( 'roh_hq_worker_last_run', null );
	roh_hq_render_levels( $levels );
	echo '<div class="roh-hq-grid">';
	echo '<section class="roh-hq-card"><h2>Today</h2><ul>';
	printf( '<li>Pending approvals: <strong>%d</strong> — <a href="%s">open Approval Center</a></li>', count( $pending ), esc_url( admin_url( 'admin.php?page=roh-hq-approvals' ) ) );
	printf( '<li>Agents working: <strong>%d</strong> · blocked: <strong>%d</strong> · idle: <strong>%d</strong></li>', count( wp_list_filter( $roster, array( 'state' => 'working' ) ) ), count( wp_list_filter( $roster, array( 'state' => 'blocked' ) ) ), count( wp_list_filter( $roster, array( 'state' => 'idle' ) ) ) );
	printf( '<li>Worker last run: %s (scheduler: %s)</li>', esc_html( $last['at'] ?? 'never' ), esc_html( roh_hq_has_action_scheduler() ? 'Action Scheduler' : 'WP-Cron, every 5 minutes' ) );
	echo '</ul></section>';

	$digest_task = (int) get_option( 'roh_hq_last_daily_digest_task', 0 );
	$task        = $digest_task ? roh_hq_get_task( $digest_task ) : null;
	echo '<section class="roh-hq-card"><h2>Latest Commander digest</h2>';
	if ( $task && ! empty( $task['result']['summary'] ) ) {
		echo '<p>' . esc_html( $task['result']['summary'] ) . '</p><p class="roh-hq-note">Task #' . (int) $task['id'] . ' · ' . esc_html( (string) $task['completed_at'] ) . ' UTC</p>';
	} else {
		echo '<p class="roh-hq-empty">No digest yet. Queue <code>commander / daily_queue</code> on the Task Queue page (it is also queued daily).</p>';
	}
	echo '</section>';

	echo '<section class="roh-hq-card roh-hq-wide"><h2>Agents</h2><table class="widefat striped"><thead><tr><th>#</th><th>Agent</th><th>State</th><th>Queue</th><th>Completion (30d)</th><th>Pending approvals</th><th>Last activity (UTC)</th></tr></thead><tbody>';
	foreach ( $roster as $a ) {
		printf(
			'<tr><td>%s</td><td>%s</td><td><span class="roh-hq-pill is-%s">%s</span></td><td>%d</td><td>%s</td><td>%d</td><td>%s</td></tr>',
			esc_html( $a['number'] ),
			esc_html( $a['name'] ),
			esc_attr( $a['state'] ),
			esc_html( strtoupper( $a['state'] ) ),
			(int) $a['queue_length'],
			null === $a['completion_rate'] ? '— (no runs)' : esc_html( round( $a['completion_rate'] * 100 ) . '% of ' . ( $a['runs_completed_30d'] + $a['runs_failed_30d'] ) ),
			(int) $a['pending_approvals'],
			esc_html( $a['last_activity'] ?? '—' )
		);
	}
	echo '</tbody></table></section></div>';
}

/**
 * Approval Center.
 */
function roh_hq_page_approvals(): void {
	$pending = roh_hq_get_approvals( array( 'status' => 'pending', 'limit' => 500 ) );
	$by_type = array();
	foreach ( $pending as $a ) {
		$by_type[ $a['type'] ][] = $a;
	}
	echo '<p class="roh-hq-note">Nothing external happens before an approval is approved. Approving records your decision only — follow-up work is queued separately. Each decision is audited.</p>';
	if ( ! $pending ) {
		echo '<p class="roh-hq-empty">No pending approvals.</p>';
	}
	foreach ( roh_hq_approval_types() as $type => $cap ) {
		if ( empty( $by_type[ $type ] ) ) {
			continue;
		}
		echo '<section class="roh-hq-card roh-hq-wide"><h2>' . esc_html( ucwords( str_replace( '_', ' ', $type ) ) ) . ' <small>(' . count( $by_type[ $type ] ) . ') — requires <code>' . esc_html( $cap ) . '</code></small></h2>';
		foreach ( $by_type[ $type ] as $a ) {
			$can     = current_user_can( $cap );
			$payload = $a['payload'];
			unset( $payload['_dedupe_key'] );
			echo '<article class="roh-hq-approval"><header><strong>#' . (int) $a['id'] . ' ' . esc_html( $a['title'] ) . '</strong>';
			echo '<span class="roh-hq-note"> requested by ' . esc_html( $a['requested_by_agent'] ?: 'owner' ) . ' · ' . esc_html( (string) $a['requested_at'] ) . ' UTC';
			if ( $a['amount_minor'] ) {
				echo ' · ' . esc_html( roh_hq_money( $a['amount_minor'], $a['currency'] ) );
			}
			if ( $a['expires_at'] ) {
				echo ' · expires ' . esc_html( (string) $a['expires_at'] ) . ' UTC';
			}
			echo '</span></header>';
			echo '<details><summary>Payload</summary><pre>' . esc_html( (string) wp_json_encode( $payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) ) . '</pre></details>';
			if ( $can ) {
				echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="roh-hq-decide">';
				echo '<input type="hidden" name="action" value="roh_hq_decide"><input type="hidden" name="approval_id" value="' . (int) $a['id'] . '">';
				wp_nonce_field( 'roh_hq_decide_' . (int) $a['id'] );
				echo '<label>Note <input type="text" name="note" maxlength="2000"></label> ';
				echo '<button class="button button-primary" name="decision" value="approved">Approve</button> ';
				echo '<button class="button" name="decision" value="rejected">Reject</button></form>';
			} else {
				echo '<p class="roh-hq-note">You lack <code>' . esc_html( $cap ) . '</code> to decide this.</p>';
			}
			echo '</article>';
		}
		echo '</section>';
	}
	$recent = array_merge(
		roh_hq_get_approvals( array( 'status' => 'approved', 'limit' => 10 ) ),
		roh_hq_get_approvals( array( 'status' => 'rejected', 'limit' => 10 ) ),
		roh_hq_get_approvals( array( 'status' => 'expired', 'limit' => 10 ) )
	);
	usort( $recent, static fn( $x, $y ) => strcmp( (string) $y['decided_at'], (string) $x['decided_at'] ) );
	echo '<section class="roh-hq-card roh-hq-wide"><h2>Recent decisions</h2>';
	if ( ! $recent ) {
		echo '<p class="roh-hq-empty">No decisions yet.</p>';
	} else {
		echo '<table class="widefat striped"><thead><tr><th>#</th><th>Type</th><th>Title</th><th>Status</th><th>Decided (UTC)</th><th>By</th><th>Note</th></tr></thead><tbody>';
		foreach ( array_slice( $recent, 0, 20 ) as $a ) {
			$u = $a['decided_by'] ? get_userdata( $a['decided_by'] ) : null;
			printf( '<tr><td>%d</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', (int) $a['id'], esc_html( $a['type'] ), esc_html( $a['title'] ), esc_html( $a['status'] ), esc_html( (string) $a['decided_at'] ), esc_html( $u ? $u->display_name : '—' ), esc_html( (string) $a['decision_note'] ) );
		}
		echo '</tbody></table>';
	}
	echo '</section>';
}

/**
 * Task queue + creation form + run worker.
 */
function roh_hq_page_tasks(): void {
	$can = current_user_can( 'roh_manage_agents' );
	if ( $can ) {
		echo '<section class="roh-hq-card roh-hq-wide"><h2>Create task</h2>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="roh-hq-form">';
		echo '<input type="hidden" name="action" value="roh_hq_create_task">';
		wp_nonce_field( 'roh_hq_create_task' );
		echo '<label>Agent <select name="agent_key" required>';
		foreach ( roh_hq_agents() as $key => $a ) {
			echo '<option value="' . esc_attr( $key ) . '">' . esc_html( $a['number'] . ' ' . $a['name'] ) . '</option>';
		}
		echo '</select></label>';
		echo '<label>Type <input name="type" required pattern="[a-z0-9_\-]{1,60}" placeholder="e.g. scan_claims, research_dossier" list="roh-hq-types"></label>';
		echo '<datalist id="roh-hq-types">';
		foreach ( array_keys( roh_hq_internal_executors() ) as $k ) {
			echo '<option value="' . esc_attr( substr( $k, strpos( $k, '.' ) + 1 ) ) . '">' . esc_html( $k . ' (internal)' ) . '</option>';
		}
		echo '</datalist>';
		echo '<label>Title <input name="title" maxlength="255"></label>';
		echo '<label>Priority <input type="number" name="priority" min="0" max="100" value="50"></label>';
		echo '<label>Executor <select name="executor"><option value="">Auto (internal if available, else Claude Code)</option><option value="internal">internal</option><option value="claude_code">claude_code</option></select></label>';
		echo '<label class="roh-hq-full">Input (JSON object) <textarea name="input" rows="4" placeholder="{&quot;expedition_id&quot;:&quot;001&quot;}"></textarea></label>';
		echo '<p class="roh-hq-note roh-hq-full">Internal executors: ' . esc_html( implode( ', ', array_keys( roh_hq_internal_executors() ) ) ) . '. Everything else runs as <code>claude_code</code> via the external worker (integrations/agents/worker.mjs).</p>';
		submit_button( 'Queue task', 'primary', 'submit', false );
		echo '</form>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="roh-hq-inline"><input type="hidden" name="action" value="roh_hq_run_worker">';
		wp_nonce_field( 'roh_hq_run_worker' );
		submit_button( 'Run worker now', 'secondary', 'submit', false );
		echo '</form></section>';
	}

	$tasks = roh_hq_get_tasks( array( 'limit' => 100 ) );
	echo '<section class="roh-hq-card roh-hq-wide"><h2>Tasks</h2>';
	if ( ! $tasks ) {
		echo '<p class="roh-hq-empty">No tasks yet.</p></section>';
		return;
	}
	echo '<table class="widefat striped"><thead><tr><th>#</th><th>Agent</th><th>Type</th><th>Title</th><th>Executor</th><th>Status</th><th>Attempts</th><th>Updated (UTC)</th><th>Result / error</th><th></th></tr></thead><tbody>';
	foreach ( $tasks as $t ) {
		$out = $t['error'] ? 'Error: ' . $t['error'] : ( $t['result']['summary'] ?? '' );
		echo '<tr><td>' . (int) $t['id'] . '</td><td>' . esc_html( $t['agent_key'] ) . '</td><td>' . esc_html( $t['type'] ) . '</td><td>' . esc_html( $t['title'] ) . '</td><td>' . esc_html( $t['executor'] ) . '</td>';
		echo '<td><span class="roh-hq-pill is-' . esc_attr( $t['status'] ) . '">' . esc_html( $t['status'] ) . '</span></td><td>' . (int) $t['attempts'] . '/' . (int) roh_hq_max_attempts() . '</td><td>' . esc_html( (string) $t['updated_at'] ) . '</td>';
		echo '<td class="roh-hq-out">' . esc_html( wp_trim_words( (string) $out, 30 ) );
		if ( $t['result'] ) {
			echo '<details><summary>Full result</summary><pre>' . esc_html( (string) wp_json_encode( $t['result'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) ) . '</pre></details>';
		}
		echo '</td><td>';
		if ( $can && ! in_array( $t['status'], array( 'completed', 'failed', 'cancelled' ), true ) ) {
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="roh_hq_cancel_task"><input type="hidden" name="task_id" value="' . (int) $t['id'] . '">';
			wp_nonce_field( 'roh_hq_cancel_task_' . (int) $t['id'] );
			echo '<button class="button-link-delete">Cancel</button></form>';
		}
		echo '</td></tr>';
	}
	echo '</tbody></table></section>';
}

/**
 * Expedition Radar.
 */
function roh_hq_page_radar(): void {
	$data = roh_hq_radar_data();
	if ( ! $data['connected'] ) {
		echo '<p class="roh-hq-empty">Not connected — ' . esc_html( $data['message'] ) . '</p>';
		return;
	}
	if ( $data['is_demo'] ) {
		echo '<p class="roh-hq-demo">DEMO DATA — not real transactions</p>';
	}
	echo '<div class="roh-hq-grid">';
	foreach ( $data['expeditions'] as $row ) {
		$e = $row['expedition'];
		$f = (array) $row['funding'];
		echo '<section class="roh-hq-card"><h2>' . esc_html( ( $e['number'] ?? $e['id'] ) . ' · ' . $e['title'] ) . '</h2>';
		echo '<p>' . esc_html( ( $e['region_label'] ?? '' ) . ' — ' . ( $e['country'] ?? '' ) ) . ' <span class="roh-hq-pill">' . esc_html( (string) $e['status'] ) . '</span> <span class="roh-hq-pill is-' . esc_attr( (string) ( $e['risk_level'] ?? '' ) ) . '">risk: ' . esc_html( (string) ( $e['risk_level'] ?? 'n/a' ) ) . '</span></p>';
		echo '<p class="roh-hq-note">Provisional — pending cultural research review. Travel authorized: ' . ( ! empty( $e['travel_authorized'] ) ? 'yes' : 'no' ) . '.</p>';
		if ( $f ) {
			$cur = (string) ( $f['currency'] ?? 'USD' );
			echo '<dl class="roh-hq-dl"><dt>Verified (settled) allocation</dt><dd>' . esc_html( roh_hq_money( (int) ( $f['allocated_settled'] ?? 0 ), $cur ) ) . '</dd><dt>Pending (not available)</dt><dd>' . esc_html( roh_hq_money( (int) ( $f['allocated_pending'] ?? 0 ), $cur ) ) . '</dd><dt>Budget target</dt><dd>' . esc_html( roh_hq_money( (int) ( $f['budget_target'] ?? 0 ), $cur ) ) . '</dd><dt>Progress</dt><dd>' . (int) ( $f['progress_pct'] ?? 0 ) . '%</dd></dl>';
			echo '<div class="roh-hq-bar"><span style="width:' . (int) min( 100, max( 0, (int) ( $f['progress_pct'] ?? 0 ) ) ) . '%"></span></div>';
		}
		if ( $row['milestones'] ) {
			echo '<ol class="roh-hq-milestones">';
			foreach ( $row['milestones'] as $m ) {
				echo '<li class="is-' . esc_attr( (string) ( $m['status'] ?? '' ) ) . '">' . esc_html( ( $m['label'] ?? $m['key'] ) . ' — ' . strtoupper( (string) ( $m['status'] ?? '' ) ) ) . '</li>';
			}
			echo '</ol>';
		}
		echo '</section>';
	}
	echo '</div>';
}

/**
 * Merchandise Intelligence.
 */
function roh_hq_page_merch(): void {
	if ( ! class_exists( 'WooCommerce' ) ) {
		echo '<p class="roh-hq-empty">WooCommerce not active — no product, inventory or conversion data is available. Run <code>merchant / inventory_report</code> after WooCommerce is installed.</p>';
	}
	$last = roh_hq_get_tasks( array( 'agent_key' => 'merchant', 'status' => 'completed', 'limit' => 1 ) );
	echo '<section class="roh-hq-card roh-hq-wide"><h2>Latest inventory report</h2>';
	if ( $last ) {
		echo '<p>' . esc_html( $last[0]['result']['summary'] ?? '' ) . '</p><p class="roh-hq-note">Task #' . (int) $last[0]['id'] . ' · ' . esc_html( (string) $last[0]['completed_at'] ) . ' UTC</p>';
	} else {
		echo '<p class="roh-hq-empty">No inventory report has been run.</p>';
	}
	echo '</section>';
}

/**
 * Creative Studio.
 */
function roh_hq_page_creative(): void {
	$budget = get_option( 'roh_creative_credit_budget', '' );
	echo '<div class="roh-hq-grid">';
	echo '<section class="roh-hq-card"><h2>Credit budget</h2>';
	echo '<p>Budget: <strong>' . esc_html( is_numeric( $budget ) ? $budget . ' credits' : 'not set' ) . '</strong> · Used (asset registry): <strong>' . (int) roh_hq_creative_credits_used() . ' credits</strong></p>';
	echo '<p class="roh-hq-honest">Higgsfield usage: credits balance must be read via Higgsfield MCP — not connected from WordPress.</p>';
	if ( current_user_can( 'roh_approve_expenses' ) ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="roh_hq_save_budget">';
		wp_nonce_field( 'roh_hq_save_budget' );
		echo '<label>Credit budget <input name="budget" inputmode="decimal" value="' . esc_attr( is_numeric( $budget ) ? (string) $budget : '' ) . '"></label> ';
		submit_button( 'Save', 'secondary', 'submit', false );
		echo '</form>';
	}
	echo '</section>';

	$pending = roh_hq_get_approvals( array( 'status' => 'pending', 'type' => 'creative_spend' ) );
	echo '<section class="roh-hq-card"><h2>Pending creative spend</h2>';
	if ( ! $pending ) {
		echo '<p class="roh-hq-empty">No pending creative_spend approvals.</p>';
	} else {
		echo '<ul>';
		foreach ( $pending as $a ) {
			echo '<li>#' . (int) $a['id'] . ' ' . esc_html( $a['title'] ) . '</li>';
		}
		echo '</ul><p><a href="' . esc_url( admin_url( 'admin.php?page=roh-hq-approvals' ) ) . '">Decide in Approval Center</a></p>';
	}
	echo '</section></div>';

	$assets = roh_hq_assets();
	echo '<section class="roh-hq-card roh-hq-wide"><h2>Asset registry</h2>';
	if ( ! $assets ) {
		echo '<p class="roh-hq-empty">No assets registered. Generated media is registered with model, prompt, references, cost and AI disclosure.</p>';
	} else {
		echo '<table class="widefat striped"><thead><tr><th>#</th><th>Collection</th><th>Path</th><th>Kind</th><th>Model</th><th>Credits</th><th>Disclosure</th><th>Approval</th><th>Created (UTC)</th></tr></thead><tbody>';
		foreach ( $assets as $r ) {
			$label = 'ai_generated' === $r['ai_disclosure'] ? 'AI-generated concept — not documentary footage' : $r['ai_disclosure'];
			printf( '<tr><td>%d</td><td>%s</td><td><code>%s</code></td><td>%s</td><td>%s</td><td>%d</td><td>%s</td><td>%s</td><td>%s</td></tr>', (int) $r['id'], esc_html( $r['collection'] ), esc_html( $r['path'] ), esc_html( $r['kind'] ), esc_html( $r['generation_model'] ), (int) $r['credit_cost'], esc_html( $label ), esc_html( $r['approval_status'] ), esc_html( (string) $r['created_at'] ) );
		}
		echo '</tbody></table>';
	}
	echo '</section>';
}

/**
 * Artisan CRM.
 */
function roh_hq_page_artisans(): void {
	$data = roh_hq_artisans();
	echo '<section class="roh-hq-card roh-hq-wide"><h2>Artisans & suppliers</h2>';
	if ( ! $data['available'] ) {
		echo '<p class="roh-hq-empty">The roh_artisan post type is not registered (expedition engine inactive). No artisan records.</p></section>';
		return;
	}
	if ( ! $data['items'] ) {
		echo '<p class="roh-hq-empty">No artisan records yet. The Artisan Scout drafts outreach only; nothing is sent without a supplier_outreach approval.</p></section>';
		return;
	}
	echo '<table class="widefat striped"><thead><tr><th>Name</th><th>Expedition</th><th>Partnership</th><th>Consent on file</th><th>Post status</th></tr></thead><tbody>';
	foreach ( $data['items'] as $i ) {
		printf( '<tr><td><a href="%s">%s</a></td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', esc_url( (string) $i['edit_link'] ), esc_html( $i['title'] ), esc_html( $i['expedition'] ?: '—' ), esc_html( $i['partnership'] ?: 'unverified' ), $i['consent'] ? 'yes' : 'no', esc_html( $i['post_status'] ) );
	}
	echo '</tbody></table></section>';
}

/**
 * Documentary pipeline.
 */
function roh_hq_page_documentary(): void {
	$data = roh_hq_pipeline_data();
	if ( ! $data['connected'] ) {
		echo '<p class="roh-hq-empty">Not connected — ' . esc_html( $data['message'] ) . '</p>';
	}
	echo '<div class="roh-hq-kanban">';
	foreach ( roh_hq_pipeline_columns() as $key => $label ) {
		echo '<section class="roh-hq-col"><h2>' . esc_html( $label ) . ' <small>' . count( $data['columns'][ $key ] ) . '</small></h2>';
		foreach ( $data['columns'][ $key ] as $card ) {
			echo '<article class="roh-hq-ep"><strong>' . esc_html( $card['title'] ) . '</strong><span>Expedition ' . esc_html( $card['expedition_id'] ) . '</span></article>';
		}
		if ( ! $data['columns'][ $key ] ) {
			echo '<p class="roh-hq-empty">—</p>';
		}
		echo '</section>';
	}
	echo '</div>';
	if ( ! empty( $data['other'] ) ) {
		echo '<p class="roh-hq-note">Episodes with an unmapped status: ' . esc_html( implode( ', ', wp_list_pluck( $data['other'], 'status' ) ) ) . '</p>';
	}
	echo '<p class="roh-hq-note">No documentary footage exists until an episode reaches Filming. AI media is never presented as documentary footage.</p>';
}

/**
 * Financial Command (owned by the engine).
 */
function roh_hq_page_finance(): void {
	echo '<section class="roh-hq-card roh-hq-wide"><h2>Financial Command</h2>';
	if ( function_exists( 'roh_get_funding_summary' ) ) {
		echo '<p>The ledger, funding summaries and milestone budgets are owned by the Expedition Engine.</p>';
		echo '<p><a class="button button-primary" href="' . esc_url( admin_url( 'admin.php?page=roh-engine' ) ) . '">Open Financial Command (engine)</a> ';
		if ( current_user_can( 'roh_manage_finances' ) ) {
			echo '<a class="button" href="' . esc_url( admin_url( 'admin.php?page=roh-engine-ledger' ) ) . '">Ledger</a>';
		}
		echo '</p>';
		$last = roh_hq_get_tasks( array( 'agent_key' => 'treasurer', 'status' => 'completed', 'limit' => 1 ) );
		echo $last ? '<p>Latest Treasurer reconciliation: ' . esc_html( $last[0]['result']['summary'] ?? '' ) . '</p>' : '<p class="roh-hq-empty">No Treasurer reconciliation has run yet (queue <code>treasurer / reconcile</code>).</p>';
	} else {
		echo '<p class="roh-hq-empty">Not connected — the Expedition Engine plugin is not active, so there is no ledger data.</p>';
	}
	echo '<p class="roh-hq-note">The Treasurer never moves money. No autonomous transfers.</p></section>';
}
