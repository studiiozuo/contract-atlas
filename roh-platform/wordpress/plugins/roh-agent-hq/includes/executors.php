<?php
/**
 * Internal executors: deterministic in-WordPress work. No external HTTP calls, no generation APIs,
 * no payments, no publication. Each returns the standard result shape:
 *   { summary, outputs[], citations[], requires_approval[], next_tasks[], log? }
 *
 * @package ROH\HQ
 */

defined( 'ABSPATH' ) || exit;

/**
 * Registry "agent.type" => callable(array $input, array $task): array.
 */
function roh_hq_internal_executors(): array {
	return apply_filters(
		'roh_hq_internal_executors',
		array(
			'treasurer.reconcile'               => 'roh_hq_exec_treasurer_reconcile',
			'compliance-guardian.scan_claims'   => 'roh_hq_exec_compliance_scan_claims',
			'merchant.inventory_report'         => 'roh_hq_exec_merchant_inventory_report',
			'creative-studio.cost_estimate'     => 'roh_hq_exec_creative_cost_estimate',
			'commander.daily_queue'             => 'roh_hq_exec_commander_daily_queue',
		)
	);
}

/**
 * Executor callable for agent/type, or null.
 */
function roh_hq_internal_executor( string $agent_key, string $type ): ?callable {
	$map = roh_hq_internal_executors();
	$cb  = $map[ $agent_key . '.' . $type ] ?? null;
	return is_callable( $cb ) ? $cb : null;
}

/**
 * Result skeleton.
 */
function roh_hq_result( string $summary, array $outputs = array(), array $extra = array() ): array {
	return array_merge(
		array(
			'summary'           => $summary,
			'outputs'           => array_values( $outputs ),
			'citations'         => array(),
			'requires_approval' => array(),
			'next_tasks'        => array(),
		),
		$extra
	);
}

/**
 * Execute a claimed internal task. Returns final status.
 */
function roh_hq_execute_internal_task( array $task ): string {
	$run_id = (int) ( $task['run_id'] ?? roh_hq_open_run_id( $task['id'] ) );
	if ( ! roh_hq_update_task( $task['id'], array( 'status' => 'running' ), 'claimed' ) ) {
		roh_hq_finish_run( $run_id, 'cancelled', 'Task no longer claimed.' );
		return 'skipped';
	}
	$cb = roh_hq_internal_executor( $task['agent_key'], $task['type'] );
	if ( ! $cb ) {
		return roh_hq_fail_attempt( $task, 'No internal executor registered.', $run_id );
	}
	try {
		$result = call_user_func( $cb, $task['input'], $task );
		if ( is_wp_error( $result ) ) {
			throw new RuntimeException( $result->get_error_message() );
		}
		$log = '';
		if ( isset( $result['log'] ) ) {
			$log = is_string( $result['log'] ) ? $result['log'] : roh_hq_json( $result['log'] );
			unset( $result['log'] );
		}
		$valid = roh_hq_validate_result( $result );
		if ( is_wp_error( $valid ) ) {
			throw new RuntimeException( $valid->get_error_message() );
		}
		return roh_hq_store_result( $task, $result, $run_id, $log );
	} catch ( Throwable $e ) {
		return roh_hq_fail_attempt( $task, get_class( $e ) . ': ' . $e->getMessage(), $run_id );
	}
}

/* ---------------------------------------------------------------------------
 * treasurer.reconcile
 * ------------------------------------------------------------------------- */

/**
 * Reconcile funding summaries from the engine and trigger milestone recalculation.
 */
function roh_hq_exec_treasurer_reconcile( array $input, array $task ): array {
	if ( ! function_exists( 'roh_get_expeditions' ) || ! function_exists( 'roh_get_funding_summary' ) ) {
		return roh_hq_result(
			'Expedition engine not active — no funding data to reconcile. Nothing was calculated.',
			array( array( 'type' => 'engine_status', 'active' => false ) )
		);
	}
	$demo     = function_exists( 'roh_is_demo_mode' ) && roh_is_demo_mode();
	$rows     = array();
	$alerts   = array();
	$totals   = array();
	$exp_list = (array) roh_get_expeditions();
	foreach ( $exp_list as $exp ) {
		$id = (string) ( $exp['id'] ?? '' );
		if ( '' === $id ) {
			continue;
		}
		$s   = (array) roh_get_funding_summary( $id );
		$cur = (string) ( $s['currency'] ?? 'USD' );
		$row = array(
			'expedition_id'     => $id,
			'title'             => (string) ( $exp['title'] ?? $id ),
			'currency'          => $cur,
			'allocated_total'   => (int) ( $s['allocated_total'] ?? 0 ),
			'allocated_settled' => (int) ( $s['allocated_settled'] ?? 0 ),
			'allocated_pending' => (int) ( $s['allocated_pending'] ?? 0 ),
			'committed_costs'   => (int) ( $s['committed_costs'] ?? 0 ),
			'spent_costs'       => (int) ( $s['spent_costs'] ?? 0 ),
			'available_cash'    => (int) ( $s['available_cash'] ?? 0 ),
			'budget_target'     => (int) ( $s['budget_target'] ?? 0 ),
			'progress_pct'      => (int) ( $s['progress_pct'] ?? 0 ),
			'is_demo'           => ! empty( $s['is_demo'] ),
		);
		if ( $row['allocated_settled'] + $row['allocated_pending'] !== $row['allocated_total'] ) {
			$alerts[] = array( 'expedition_id' => $id, 'severity' => 'high', 'message' => 'allocated_settled + allocated_pending does not equal allocated_total.' );
		}
		if ( $row['spent_costs'] > $row['committed_costs'] && $row['committed_costs'] > 0 ) {
			$alerts[] = array( 'expedition_id' => $id, 'severity' => 'medium', 'message' => 'Spent costs exceed committed costs.' );
		}
		if ( $row['spent_costs'] > $row['allocated_settled'] ) {
			$alerts[] = array( 'expedition_id' => $id, 'severity' => 'high', 'message' => 'Spent costs exceed settled (verified) allocation.' );
		}
		$totals[ $cur ] = array(
			'allocated_settled' => ( $totals[ $cur ]['allocated_settled'] ?? 0 ) + $row['allocated_settled'],
			'allocated_pending' => ( $totals[ $cur ]['allocated_pending'] ?? 0 ) + $row['allocated_pending'],
			'spent_costs'       => ( $totals[ $cur ]['spent_costs'] ?? 0 ) + $row['spent_costs'],
		);
		$rows[] = $row;
	}
	do_action( 'roh_recalculate_milestones' );
	$summary = sprintf(
		'Reconciled %d expedition(s); %d alert(s).%s Milestone recalculation requested from the engine.',
		count( $rows ),
		count( $alerts ),
		$demo ? ' DEMO DATA — not real transactions.' : ''
	);
	return roh_hq_result(
		$summary,
		array(
			array( 'type' => 'funding_reconciliation', 'is_demo' => $demo, 'expeditions' => $rows, 'totals_by_currency' => $totals ),
			array( 'type' => 'alerts', 'items' => $alerts ),
		),
		array( 'log' => 'Engine functions: roh_get_expeditions, roh_get_funding_summary; fired roh_recalculate_milestones.' )
	);
}

/* ---------------------------------------------------------------------------
 * compliance-guardian.scan_claims
 * ------------------------------------------------------------------------- */

/**
 * Claim rules: key => [regex, severity, message].
 */
function roh_hq_claim_rules(): array {
	return apply_filters(
		'roh_hq_claim_rules',
		array(
			'investment'    => array( '/\binvest(?:ment|ments|ing|or|ors|ed)?\b/i', 'high', 'Investment language — purchases are not investments.' ),
			'returns'       => array( '/\b(?:guaranteed|expected|annual|high|financial)\s+returns?\b|\breturns?\s+on\s+(?:your\s+)?investment\b|\bROI\b/i', 'high', 'Financial-return language.' ),
			'shareholder'   => array( '/\bshare\s?holders?\b|\bequity\s+stake\b|\bdividends?\b/i', 'high', 'Ownership / shareholder language.' ),
			'guaranteed'    => array( '/\bguarantee(?:d|s)?\b/i', 'medium', 'Guarantee claim — confirm it is a real, documented guarantee.' ),
			'profit_share'  => array( '/\bprofit[\s-]?shar(?:e|es|ing)\b/i', 'high', 'Profit-share language.' ),
			'limited_time'  => array( '/\blimited[\s-]time\s+only\b/i', 'medium', '"Limited time only" — needs a real, stated end date.' ),
		)
	);
}

/**
 * Is the match negated ("not an investment", "no profit share")?
 */
function roh_hq_is_negated( string $text, int $offset ): bool {
	$before = strtolower( substr( $text, max( 0, $offset - 40 ), min( 40, $offset ) ) );
	return (bool) preg_match( '/\b(?:not|no|never|isn\'t|aren\'t|without|non)\b[^.!?]*$/', $before );
}

/**
 * Excerpt around an offset.
 */
function roh_hq_excerpt( string $text, int $offset, int $len = 60 ): string {
	$start = max( 0, $offset - $len );
	return trim( ( $start > 0 ? '…' : '' ) . mb_strcut( $text, $start, $len * 2 + 20 ) . '…' );
}

/**
 * Scan published content for risky claims.
 *
 * Input: post_ids (optional int[]), limit (default 500).
 */
function roh_hq_exec_compliance_scan_claims( array $input, array $task ): array {
	$types = array_values( array_filter( array( 'post', 'page', 'product', 'roh_expedition', 'roh_episode', 'roh_relic', 'roh_artisan' ), 'post_type_exists' ) );
	$args  = array(
		'post_type'        => $types,
		'post_status'      => 'publish',
		'posts_per_page'   => max( 1, min( 2000, (int) ( $input['limit'] ?? 500 ) ) ),
		'orderby'          => 'ID',
		'order'            => 'DESC',
		'no_found_rows'    => true,
		'suppress_filters' => true,
	);
	if ( ! empty( $input['post_ids'] ) && is_array( $input['post_ids'] ) ) {
		$args['post__in'] = array_map( 'intval', $input['post_ids'] );
	}
	$posts = get_posts( $args );

	// AI asset paths from the registry (to catch "documentary footage" next to AI media).
	global $wpdb;
	$assets_table = roh_hq_table( 'assets' );
	$ai_paths     = array_filter( (array) $wpdb->get_col( "SELECT path FROM {$assets_table} WHERE ai_disclosure = 'ai_generated'" ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

	$rules    = roh_hq_claim_rules();
	$findings = array();
	foreach ( $posts as $post ) {
		$raw  = $post->post_title . "\n" . $post->post_excerpt . "\n" . $post->post_content;
		$text = trim( preg_replace( '/\s+/', ' ', wp_strip_all_tags( $raw ) ) );
		$add  = static function ( string $rule, string $severity, string $message, int $offset ) use ( &$findings, $post, $text ) {
			$findings[] = array(
				'post_id'   => (int) $post->ID,
				'post_type' => $post->post_type,
				'title'     => $post->post_title,
				'rule'      => $rule,
				'severity'  => $severity,
				'message'   => $message,
				'excerpt'   => roh_hq_excerpt( $text, $offset ),
			);
		};
		foreach ( $rules as $key => $rule ) {
			if ( preg_match_all( $rule[0], $text, $m, PREG_OFFSET_CAPTURE ) ) {
				foreach ( $m[0] as $hit ) {
					if ( ! roh_hq_is_negated( $text, (int) $hit[1] ) ) {
						$severity = $rule[1];
						$message  = $rule[2];
						if ( 'limited_time' === $key && preg_match( '/countdown|data-countdown|timer/i', $raw ) ) {
							$severity = 'high';
							$message  = '"Limited time only" combined with a countdown — fake urgency is not allowed.';
						}
						$add( $key, $severity, $message, (int) $hit[1] );
						break; // One finding per rule per post.
					}
				}
			}
		}
		// Authentic / verified on unsourced relics.
		if ( in_array( $post->post_type, array( 'roh_relic', 'product' ), true ) ) {
			$sourcing = (string) get_post_meta( $post->ID, '_roh_sourcing_status', true );
			if ( ! in_array( $sourcing, array( 'sourced', 'verified' ), true ) && preg_match( '/\b(?:authentic|verified|certified|genuine)\b/i', $text, $mm, PREG_OFFSET_CAPTURE ) && ! roh_hq_is_negated( $text, (int) $mm[0][1] ) ) {
				$add( 'unsourced_authenticity', 'high', 'Authenticity claim on an item without verified provenance (_roh_sourcing_status is "' . ( $sourcing ?: 'unset' ) . '"). Use "COMING SOON — NOT YET SOURCED".', (int) $mm[0][1] );
			}
		}
		// "Documentary footage" near AI media.
		if ( preg_match_all( '/documentary\s+footage/i', $text, $dm, PREG_OFFSET_CAPTURE ) ) {
			foreach ( $dm[0] as $hit ) {
				if ( roh_hq_is_negated( $text, (int) $hit[1] ) ) {
					continue;
				}
				$window   = substr( $text, max( 0, (int) $hit[1] - 300 ), 600 );
				$near_ai  = (bool) preg_match( '/ai[\s-]generated|higgsfield|generated\s+with\s+ai|\bAI\b/i', $window );
				$has_path = false;
				foreach ( $ai_paths as $p ) {
					if ( '' !== $p && false !== strpos( $raw, basename( $p ) ) ) {
						$has_path = true;
						break;
					}
				}
				if ( $near_ai || $has_path ) {
					$add( 'ai_as_documentary', 'high', 'AI media described as documentary footage. Label: "AI-generated concept — not documentary footage".', (int) $hit[1] );
					break;
				}
			}
		}
	}
	$high = count( array_filter( $findings, static fn( $f ) => 'high' === $f['severity'] ) );
	return roh_hq_result(
		sprintf( 'Scanned %d published item(s): %d finding(s), %d high severity.', count( $posts ), count( $findings ), $high ),
		array(
			array(
				'type'          => 'claim_findings',
				'scanned'       => count( $posts ),
				'post_types'    => $types,
				'findings'      => $findings,
				'high_severity' => $high,
			),
		),
		array( 'log' => 'Rules: ' . implode( ', ', array_keys( $rules ) ) . ', unsourced_authenticity, ai_as_documentary.' )
	);
}

/* ---------------------------------------------------------------------------
 * merchant.inventory_report
 * ------------------------------------------------------------------------- */

/**
 * Inventory report from WooCommerce, or an explicit "not active" result.
 */
function roh_hq_exec_merchant_inventory_report( array $input, array $task ): array {
	if ( ! class_exists( 'WooCommerce' ) || ! function_exists( 'wc_get_products' ) ) {
		return roh_hq_result( 'WooCommerce not active — no inventory data available.', array( array( 'type' => 'inventory', 'woocommerce_active' => false ) ) );
	}
	$low      = max( 0, (int) ( $input['low_stock_threshold'] ?? 5 ) );
	$products = wc_get_products( array( 'limit' => 500, 'status' => array( 'publish', 'draft', 'private' ) ) );
	$items    = array();
	$missing  = array();
	$low_list = array();
	foreach ( $products as $p ) {
		$exp = (string) $p->get_meta( '_roh_expedition_id' );
		if ( '' === $exp ) {
			$missing[] = array( 'product_id' => $p->get_id(), 'name' => $p->get_name() );
		}
		$qty  = $p->managing_stock() ? (int) $p->get_stock_quantity() : null;
		$item = array(
			'product_id'    => $p->get_id(),
			'sku'           => $p->get_sku(),
			'name'          => $p->get_name(),
			'status'        => $p->get_status(),
			'expedition_id' => $exp,
			'stock_status'  => $p->get_stock_status(),
			'stock_qty'     => $qty,
		);
		if ( null !== $qty && $qty <= $low ) {
			$low_list[] = $item;
		}
		$items[] = $item;
	}
	return roh_hq_result(
		sprintf( '%d product(s); %d at or below %d units; %d missing _roh_expedition_id.', count( $items ), count( $low_list ), $low, count( $missing ) ),
		array(
			array( 'type' => 'inventory', 'woocommerce_active' => true, 'products' => $items ),
			array( 'type' => 'low_stock', 'threshold' => $low, 'items' => $low_list ),
			array( 'type' => 'missing_expedition_id', 'items' => $missing ),
		)
	);
}

/* ---------------------------------------------------------------------------
 * creative-studio.cost_estimate
 * ------------------------------------------------------------------------- */

/**
 * Credits already used (sum of registered asset costs).
 */
function roh_hq_creative_credits_used(): int {
	global $wpdb;
	$t = roh_hq_table( 'assets' );
	return (int) $wpdb->get_var( "SELECT COALESCE(SUM(credit_cost),0) FROM {$t}" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
}

/**
 * Compare a planned batch against the credit budget. NEVER calls any generation API.
 *
 * Input: collection (string), items [{label, kind, credit_cost}], credits_balance (number, optional —
 * must come from mcp__Higgsfield__balance, read by a Claude Code session; WordPress cannot read it).
 */
function roh_hq_exec_creative_cost_estimate( array $input, array $task ): array {
	$items = array();
	foreach ( (array) ( $input['items'] ?? array() ) as $i => $item ) {
		if ( ! is_array( $item ) || ! isset( $item['credit_cost'] ) || ! is_numeric( $item['credit_cost'] ) || $item['credit_cost'] < 0 ) {
			throw new InvalidArgumentException( "items[{$i}].credit_cost must be a non-negative number" );
		}
		$items[] = array(
			'label'       => sanitize_text_field( (string) ( $item['label'] ?? 'item ' . ( $i + 1 ) ) ),
			'kind'        => in_array( $item['kind'] ?? '', array( 'image', 'video', 'carousel', 'thumbnail' ), true ) ? $item['kind'] : 'image',
			'credit_cost' => (float) $item['credit_cost'],
		);
	}
	if ( ! $items ) {
		throw new InvalidArgumentException( 'items must contain at least one planned generation with credit_cost' );
	}
	$collection = sanitize_title( (string) ( $input['collection'] ?? '' ) );
	$total      = array_sum( wp_list_pluck( $items, 'credit_cost' ) );
	$budget_raw = get_option( 'roh_creative_credit_budget', '' );
	$budget     = is_numeric( $budget_raw ) ? (float) $budget_raw : null;
	$used       = roh_hq_creative_credits_used();
	$remaining  = null === $budget ? null : $budget - $used;
	$balance    = isset( $input['credits_balance'] ) && is_numeric( $input['credits_balance'] ) ? (float) $input['credits_balance'] : null;

	$reasons = array();
	if ( null === $budget ) {
		$reasons[] = 'No credit budget set (option roh_creative_credit_budget).';
	} elseif ( $total > $remaining ) {
		$reasons[] = sprintf( 'Batch of %s credits exceeds remaining budget of %s.', $total, $remaining );
	}
	if ( null === $balance ) {
		$reasons[] = 'Higgsfield balance unknown — it must be read via mcp__Higgsfield__balance in a Claude Code session; WordPress is not connected to Higgsfield.';
	} elseif ( $balance < $total ) {
		$reasons[] = sprintf( 'Higgsfield balance %s is below the batch cost %s.', $balance, $total );
	}
	$test_batch = array_slice( $items, 0, min( 2, count( $items ) ) );
	$estimate   = array(
		'type'              => 'credit_estimate',
		'collection'        => $collection,
		'items'             => $items,
		'total_credits'     => $total,
		'budget_credits'    => $budget,
		'used_credits'      => $used,
		'remaining_credits' => $remaining,
		'balance_credits'   => $balance,
		'test_batch_first'  => $test_batch,
		'generation_called' => false,
	);
	$extra = array( 'log' => 'No generation API was called. Estimate only.' );
	if ( $reasons ) {
		$extra['requires_approval'] = array(
			array(
				'type'       => 'creative_spend',
				'title'      => sprintf( 'Creative spend: %s credits for %s (%d item(s))', $total, $collection ?: 'unspecified collection', count( $items ) ),
				'payload'    => array(
					'collection'    => $collection,
					'total_credits' => $total,
					'items'         => $items,
					'reasons'       => $reasons,
					'test_batch'    => $test_batch,
					'note'          => 'Run the test batch first. Preserve garment artwork, typography, colors and placement. Label outputs "AI-generated concept — not documentary footage".',
				),
				'dedupe_key' => 'creative-' . md5( roh_hq_json( $items ) . $collection ),
			),
		);
	}
	return roh_hq_result(
		$reasons ? 'Approval required before any generation: ' . implode( ' ', $reasons ) : sprintf( 'Batch of %s credits is within budget (%s remaining). Generation may proceed in Claude Code, test batch first.', $total, $remaining ),
		array( $estimate ),
		$extra
	);
}

/* ---------------------------------------------------------------------------
 * commander.daily_queue
 * ------------------------------------------------------------------------- */

/**
 * Aggregate the owner's daily approval queue and blockers. The digest is stored on the run log.
 */
function roh_hq_exec_commander_daily_queue( array $input, array $task ): array {
	global $wpdb;
	$tasks_t = roh_hq_table( 'tasks' );

	$pending = roh_hq_get_approvals( array( 'status' => 'pending', 'limit' => 500 ) );
	$by_type = array();
	foreach ( $pending as $a ) {
		$by_type[ $a['type'] ][] = array( 'id' => $a['id'], 'title' => $a['title'], 'requested_at' => $a['requested_at'], 'agent' => $a['requested_by_agent'] );
	}
	$failed = $wpdb->get_results( $wpdb->prepare( "SELECT id, agent_key, type, title, error, updated_at FROM {$tasks_t} WHERE status = 'failed' AND updated_at >= %s ORDER BY id DESC LIMIT 50", roh_hq_now( -7 * DAY_IN_SECONDS ) ), ARRAY_A );
	$blocked = $wpdb->get_results( "SELECT id, agent_key, type, title, updated_at FROM {$tasks_t} WHERE status = 'needs_approval' ORDER BY id ASC LIMIT 50", ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$counts  = $wpdb->get_results( "SELECT agent_key, status, COUNT(*) AS n FROM {$tasks_t} WHERE status IN ('queued','claimed','running','needs_approval') GROUP BY agent_key, status", ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$per     = array();
	foreach ( roh_hq_agents() as $key => $agent ) {
		$per[ $key ] = array( 'queued' => 0, 'claimed' => 0, 'running' => 0, 'needs_approval' => 0 );
	}
	foreach ( (array) $counts as $c ) {
		if ( isset( $per[ $c['agent_key'] ] ) ) {
			$per[ $c['agent_key'] ][ $c['status'] ] = (int) $c['n'];
		}
	}
	$stale = array_filter( (array) $blocked, static fn( $b ) => $b['updated_at'] < roh_hq_now( -2 * DAY_IN_SECONDS ) );

	$digest = array(
		'generated_at'              => roh_hq_now(),
		'pending_approvals_by_type' => $by_type,
		'pending_approvals_total'   => count( $pending ),
		'failed_tasks_7d'           => (array) $failed,
		'blocked_tasks'             => (array) $blocked,
		'blocked_over_48h'          => array_values( $stale ),
		'open_tasks_per_agent'      => $per,
	);
	update_option( 'roh_hq_last_daily_digest_task', (int) $task['id'], false );
	return roh_hq_result(
		sprintf( 'Daily queue: %d pending approval(s), %d blocked task(s) (%d over 48h), %d failed in 7 days.', count( $pending ), count( (array) $blocked ), count( $stale ), count( (array) $failed ) ),
		array( array_merge( array( 'type' => 'daily_digest' ), $digest ) ),
		array( 'log' => roh_hq_json( $digest ) )
	);
}

/* ---------------------------------------------------------------------------
 * Asset registry ingestion (creative-studio results)
 * ------------------------------------------------------------------------- */

add_action( 'roh_hq_task_finished', 'roh_hq_register_assets_from_result', 10, 3 );

/**
 * Register one generated / documentary asset. Returns the row id (0 on invalid input).
 *
 * @param array $asset collection, path, kind, source_references[], generation_model, generation_prompt,
 *                     credit_cost, ai_disclosure (ai_generated|documentary|edited), approval_id.
 */
function roh_hq_register_asset( array $asset ): int {
	global $wpdb;
	$path = (string) ( $asset['path'] ?? '' );
	// Assets live under /roh-assets/<collection>/...; reject traversal and anything else.
	if ( ! preg_match( '#^/?roh-assets/[A-Za-z0-9._\-/]+$#', $path ) || false !== strpos( $path, '..' ) ) {
		return 0;
	}
	$kind        = in_array( $asset['kind'] ?? '', array( 'image', 'video', 'carousel', 'thumbnail' ), true ) ? $asset['kind'] : 'image';
	$disclosure  = in_array( $asset['ai_disclosure'] ?? '', array( 'ai_generated', 'documentary', 'edited' ), true ) ? $asset['ai_disclosure'] : 'ai_generated';
	$approval_id = (int) ( $asset['approval_id'] ?? 0 );
	$approval    = $approval_id ? roh_hq_get_approval( $approval_id ) : null;
	$status      = ( $approval && 'creative_spend' === $approval['type'] && 'approved' === $approval['status'] ) ? 'approved_spend' : 'pending';
	$ok          = $wpdb->insert(
		roh_hq_table( 'assets' ),
		array(
			'collection'        => sanitize_title( (string) ( $asset['collection'] ?? '' ) ),
			'path'              => '/' . ltrim( $path, '/' ),
			'kind'              => $kind,
			'source_references' => roh_hq_json( array_values( array_map( 'strval', (array) ( $asset['source_references'] ?? array() ) ) ) ),
			'generation_model'  => sanitize_text_field( (string) ( $asset['generation_model'] ?? '' ) ),
			'generation_prompt' => sanitize_textarea_field( (string) ( $asset['generation_prompt'] ?? '' ) ),
			'credit_cost'       => max( 0, (int) ceil( (float) ( $asset['credit_cost'] ?? 0 ) ) ),
			'created_at'        => roh_hq_now(),
			'approval_status'   => $status,
			'ai_disclosure'     => $disclosure,
			'approval_id'       => $approval_id,
		),
		array( '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%d' )
	);
	return $ok ? (int) $wpdb->insert_id : 0;
}

/**
 * After a creative-studio task finishes, register outputs of type "asset".
 */
function roh_hq_register_assets_from_result( $task_id, $status, $result ): void {
	$task = roh_hq_get_task( (int) $task_id );
	if ( ! $task || 'creative-studio' !== $task['agent_key'] || ! is_array( $result ) ) {
		return;
	}
	foreach ( (array) ( $result['outputs'] ?? array() ) as $out ) {
		if ( is_array( $out ) && 'asset' === ( $out['type'] ?? '' ) ) {
			$out['approval_id'] = $out['approval_id'] ?? ( $task['input']['creative_spend_approval_id'] ?? 0 );
			$id                 = roh_hq_register_asset( $out );
			if ( $id ) {
				roh_hq_audit( 'asset_registered', 'asset', (string) $id, array( 'task_id' => (int) $task_id, 'path' => $out['path'] ) );
			}
		}
	}
}
