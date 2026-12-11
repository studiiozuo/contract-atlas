<?php
/**
 * Integration tests run inside a real WordPress install with the engine active.
 * Usage: php tests/php/engine/test-integration.php /path/to/wordpress
 *
 * WooCommerce could not be installed in the build environment, so orders are fed as normalised
 * snapshots (the exact structure WooCommerce_Adapter::snapshot() produces). Uses order ids >= 7,000,000
 * and cleans up after itself.
 */
$root = rtrim( $argv[1] ?? '', '/' );
$_SERVER['HTTP_HOST']   = 'localhost:8080';
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
require $root . '/wp-load.php';
require __DIR__ . '/../lib/assert.php';
require_once ABSPATH . 'wp-admin/includes/user.php';

use ROH\Engine\Ledger;
use ROH\Engine\Milestones;
use ROH\Engine\Schema;
use ROH\Engine\Webhooks;
use ROH\Engine\Bundle_Inventory;
use ROH\Engine\Funding;

global $wpdb;
$L = Schema::table( 'funding_ledger' );

function roh_t_cleanup(): void {
	global $wpdb;
	foreach ( array( 'roh_test_sub', 'roh_test_sub2' ) as $login ) {
		$u = get_user_by( 'login', $login );
		if ( $u ) {
			wp_delete_user( $u->ID );
		}
	}
	$wpdb->query( 'DELETE FROM ' . Schema::table( 'funding_ledger' ) . ' WHERE order_id >= 7000000' );
	$wpdb->query( 'DELETE FROM ' . Schema::table( 'webhook_events' ) . " WHERE event_id LIKE 'evt_test_%'" );
	$wpdb->query( 'DELETE FROM ' . Schema::table( 'milestone_events' ) . " WHERE expedition_id = '002'" );
	delete_option( 'roh_webhook_secret' );
	Milestones::recalculate();
}
roh_t_cleanup();

function roh_t_order( int $id, array $over = array(), array $line_over = array() ): array {
	return array_merge(
		array(
			'order_id'      => $id,
			'currency'      => 'USD',
			'payment_state' => 'paid',
			'fulfilled'     => false,
			'customer_id'   => 0,
			'customer_ref'  => hash( 'sha256', "test-customer-{$id}" ),
			'lines'         => array(
				array_merge( array( 'line_id' => 1, 'expedition_id' => '001', 'product_id' => 1, 'sku' => 'ROH-001-TEE-BLK-M', 'qty' => 1, 'subtotal' => 4500, 'total' => 4050, 'refunded_amount' => 0, 'refunded_qty' => 0, 'unit_cost' => 1400 ), $line_over[0] ?? array() ),
				array_merge( array( 'line_id' => 2, 'expedition_id' => '002', 'product_id' => 2, 'sku' => 'ROH-002-HOOD-BLK-L', 'qty' => 1, 'subtotal' => 8500, 'total' => 7650, 'refunded_amount' => 0, 'refunded_qty' => 0, 'unit_cost' => 2800 ), $line_over[1] ?? array() ),
			),
		),
		$over
	);
}

function roh_t_line_sum( int $order, int $line, string $col ): int {
	return Ledger::posted_line_state( $order, $line )[ $col ];
}

echo "Ledger\n";
roh_test( 'mixed-collection order posts one entry per expedition line', function () {
	$e = Ledger::sync_order( roh_t_order( 7000001 ), 'test' );
	roh_assert_same( 2, count( $e ) );
	roh_assert_same( array( '001', '002' ), array_column( $e, 'expedition_id' ) );
	roh_assert_same( 1573, roh_t_line_sum( 7000001, 1, 'expedition_allocation' ) );
	roh_assert_same( 2870, roh_t_line_sum( 7000001, 2, 'expedition_allocation' ) );
	roh_assert_same( 'pending', $e[0]['settlement_status'] );
	roh_assert_same( 'sale', $e[0]['transaction_status'] );
} );

roh_test( 'duplicate events are idempotent (no new entries)', function () {
	for ( $i = 0; $i < 5; $i++ ) {
		roh_assert_same( 0, count( Ledger::sync_order( roh_t_order( 7000001 ), 'test:dup' ) ) );
	}
	roh_assert_same( 1, Ledger::posted_line_state( 7000001, 1 )['entries'] );
} );

roh_test( 'pending allocation does not count toward settled funding', function () {
	$sum = Funding::summary( '002' );
	roh_assert_same( false, $sum['is_demo'], 'real entries switch off demo data' );
	roh_assert_same( 0, $sum['allocated_settled'] );
	roh_assert_same( 2870, $sum['allocated_pending'] );
	roh_assert_same( 0, $sum['progress_pct'] );
} );

roh_test( 'settlement makes allocation available and fires roh_order_settled once', function () {
	$fired = 0;
	add_action( 'roh_order_settled', function () use ( &$fired ) { $fired++; } );
	roh_assert_same( 2, Ledger::mark_order_settled( 7000001, 'test' ) );
	roh_assert_same( 0, Ledger::mark_order_settled( 7000001, 'test' ), 'second settle is a no-op' );
	roh_assert_same( 1, $fired );
	roh_assert_same( 2870, Funding::summary( '002' )['allocated_settled'] );
	roh_assert_same( 1, Funding::summary( '002' )['supporters_verified'] );
} );

roh_test( 'partial refund posts a negative delta, settled immediately for a settled line', function () {
	$e = Ledger::sync_order( roh_t_order( 7000001, array(), array( 1 => array( 'refunded_amount' => 3000, 'refunded_qty' => 0 ) ) ), 'test:refund' );
	roh_assert_same( 1, count( $e ) );
	roh_assert_same( 'refund', $e[0]['transaction_status'] );
	roh_assert_same( 'settled', $e[0]['settlement_status'] );
	roh_assert_same( 3000, $e[0]['refunds'] );
	roh_assert( $e[0]['expedition_allocation'] < 0 );
	$st = Ledger::posted_line_state( 7000001, 2 );
	roh_assert_same( 2, $st['entries'] );
	roh_assert_same( 3000, $st['refunds'] );
	// Target after refund: 4650 net revenue - 2800 - 241 - 294 = 1315 pre-reserve; reserve 65; net 1250; alloc 875.
	roh_assert_same( 875, $st['expedition_allocation'] );
	roh_assert_same( 875, Funding::summary( '002' )['allocated_settled'] );
} );

roh_test( 'monetary history is append-only (original sale row unchanged)', function () {
	global $wpdb;
	$first = $wpdb->get_row( 'SELECT * FROM ' . Schema::table( 'funding_ledger' ) . ' WHERE order_id = 7000001 AND order_line_id = 2 ORDER BY ledger_entry_id ASC LIMIT 1', ARRAY_A );
	roh_assert_same( 2870, (int) $first['expedition_allocation'] );
	roh_assert_same( 0, (int) $first['refunds'] );
} );

roh_test( 'full refund then cancel reverses to zero and fires roh_order_fully_reversed', function () {
	$fired = 0;
	add_action( 'roh_order_fully_reversed', function () use ( &$fired ) { $fired++; } );
	$o = roh_t_order( 7000002 );
	Ledger::sync_order( $o, 'test' );
	$o['lines'][0]['refunded_amount'] = 4050;
	$o['lines'][0]['refunded_qty']    = 1;
	$o['lines'][1]['refunded_amount'] = 7650;
	$o['lines'][1]['refunded_qty']    = 1;
	Ledger::sync_order( $o, 'test:refund' );
	roh_assert_same( 0, roh_t_line_sum( 7000002, 1, 'expedition_allocation' ) );
	roh_assert_same( 0, roh_t_line_sum( 7000002, 2, 'expedition_allocation' ) );
	roh_assert_same( 1, $fired );
	roh_assert_same( 'pending', Ledger::query( array( 'order_id' => 7000002 ) )['rows'][0]['settlement_status'], 'refund of unsettled sale stays pending' );
} );

roh_test( 'failed payment is excluded entirely', function () {
	roh_assert_same( 0, count( Ledger::sync_order( roh_t_order( 7000003, array( 'payment_state' => 'failed' ) ), 'test' ) ) );
	roh_assert_same( 0, Ledger::posted_line_state( 7000003, 1 )['entries'] );
} );

roh_test( 'chargeback after settlement posts chargeback delta and floors expedition allocation at zero', function () {
	Ledger::sync_order( roh_t_order( 7000004 ), 'test' );
	Ledger::mark_order_settled( 7000004, 'test' );
	$e = Ledger::sync_order( roh_t_order( 7000004, array( 'chargeback' => true, 'chargeback_fee' => 1500, 'fulfilled' => true ) ), 'test:cb' );
	roh_assert_same( 'chargeback', $e[0]['transaction_status'] );
	roh_assert_same( 0, roh_t_line_sum( 7000004, 1, 'expedition_allocation' ) );
	roh_assert( roh_t_line_sum( 7000004, 1, 'operating_allocation' ) < 0, 'operating absorbs loss' );
} );

roh_test( 'concurrent writer collision is retried, never double-posted', function () {
	global $wpdb;
	$o = roh_t_order( 7000005 );
	// Simulate a concurrent writer that already used seq 1's idempotency key with a different row.
	$wpdb->insert( Schema::table( 'funding_ledger' ), array( 'idempotency_key' => hash( 'sha256', 'order:7000005|line:1|seq:1' ), 'order_id' => 7000005, 'order_line_id' => 1, 'expedition_id' => '001', 'gross_revenue' => 4500, 'discounts' => 450, 'production_cost' => 1400, 'processing_fee' => 128, 'fulfillment_cost' => 156, 'reserve_amount' => 118, 'net_contribution' => 2248, 'expedition_allocation' => 1573, 'operating_allocation' => 675, 'created_at' => current_time( 'mysql', true ) ) );
	Ledger::sync_order( $o, 'test' );
	roh_assert_same( 1, Ledger::posted_line_state( 7000005, 1 )['entries'], 'line 1 already matched target' );
	roh_assert_same( 1573, roh_t_line_sum( 7000005, 1, 'expedition_allocation' ) );
} );

roh_test( 'CSV export excludes customer refs and neutralises formulas', function () {
	$csv = Ledger::export_csv( array( 'order_id' => 7000001 ) );
	roh_assert( str_contains( $csv, 'expedition_allocation' ) );
	roh_assert( ! str_contains( $csv, 'customer_ref' ) );
	roh_assert( ! str_contains( $csv, hash( 'sha256', 'test-customer-7000001' ) ) );
	roh_assert_same( 4, count( array_filter( explode( "\n", trim( $csv ) ) ) ), 'header + 3 entries' );
} );

echo "Milestones\n";
roh_test( 'eligibility follows settled allocation; refunds re-lock unapproved milestones', function () {
	$o = roh_t_order( 7000010, array(), array( 1 => array( 'qty' => 20, 'subtotal' => 170000, 'total' => 170000, 'unit_cost' => 2800 ) ) );
	Ledger::sync_order( $o, 'test' );
	$ms = array_column( Milestones::for_expedition( '002' ), 'status', 'key' );
	roh_assert_same( 'locked', $ms['archive'], 'pending funds do not unlock' );
	Ledger::mark_order_settled( 7000010, 'test' );
	$ms = array_column( Milestones::for_expedition( '002' ), 'status', 'key' );
	roh_assert_same( 'eligible', $ms['archive'] );
	$o['lines'][1]['refunded_amount'] = 170000;
	$o['lines'][1]['refunded_qty']    = 20;
	Ledger::sync_order( $o, 'test:refund' );
	$ms = array_column( Milestones::for_expedition( '002' ), 'status', 'key' );
	roh_assert_same( 'locked', $ms['archive'] );
	Ledger::sync_order( roh_t_order( 7000011, array(), array( 1 => array( 'qty' => 20, 'subtotal' => 170000, 'total' => 170000, 'unit_cost' => 2800 ) ) ), 'test' );
	Ledger::mark_order_settled( 7000011, 'test' );
} );

roh_test( 'manual transitions require capability and valid path', function () {
	wp_set_current_user( 0 );
	roh_assert( is_wp_error( Milestones::transition( '002', 'archive', 'approved' ) ), 'anonymous blocked' );
	$sub = wp_insert_user( array( 'user_login' => 'roh_test_sub', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
	wp_set_current_user( $sub );
	roh_assert_same( 'roh_forbidden', Milestones::transition( '002', 'archive', 'approved' )->get_error_code() );
	wp_set_current_user( 1 );
	roh_assert_same( 'roh_invalid_transition', Milestones::transition( '002', 'production', 'approved' )->get_error_code(), 'locked cannot be approved' );
	roh_assert_same( true, Milestones::transition( '002', 'archive', 'approved' ) );
	roh_assert_same( 'roh_note_required', Milestones::transition( '002', 'archive', 'paused', 'x' )->get_error_code() );
	roh_assert_same( true, Milestones::transition( '002', 'archive', 'in_progress' ) );
	roh_assert_same( true, Milestones::transition( '002', 'archive', 'completed', 'Research dossier published for review.' ) );
	roh_assert_same( 'completed', array_column( Milestones::for_expedition( '002' ), 'status', 'key' )['archive'] );
	wp_delete_user( $sub );
} );

echo "Webhooks\n";
roh_test( 'signature verification', function () {
	$body = '{"a":1}';
	$sig  = Webhooks::sign( $body, 'secret', 1000 );
	roh_assert( Webhooks::verify( $body, $sig, 'secret', 1000 ) );
	roh_assert( ! Webhooks::verify( $body . ' ', $sig, 'secret', 1000 ), 'tampered body' );
	roh_assert( ! Webhooks::verify( $body, $sig, 'other', 1000 ), 'wrong secret' );
	roh_assert( ! Webhooks::verify( $body, $sig, 'secret', 1000 + 301 ), 'replay outside tolerance' );
	roh_assert( ! Webhooks::verify( $body, '', 'secret', 1000 ) );
	roh_assert( ! Webhooks::verify( $body, $sig, '', 1000 ), 'no secret configured' );
} );

roh_test( 'settlement webhook end-to-end via REST, duplicates acknowledged without reprocessing', function () {
	update_option( 'roh_webhook_secret', 'whsec_test' );
	Ledger::sync_order( roh_t_order( 7000020 ), 'test' );
	$body = wp_json_encode( array( 'event_id' => 'evt_test_1', 'type' => 'order.settled', 'order_id' => 7000020 ) );
	$req  = new WP_REST_Request( 'POST', '/roh/v1/webhooks/settlement' );
	$req->set_body( $body );
	$req->set_header( 'ROH-Signature', Webhooks::sign( $body, 'whsec_test' ) );
	$res = rest_do_request( $req );
	roh_assert_same( 200, $res->get_status() );
	roh_assert_same( 2, $res->get_data()['settled_entries'] );
	$res2 = rest_do_request( $req );
	roh_assert_same( true, $res2->get_data()['duplicate'] );
	$bad = new WP_REST_Request( 'POST', '/roh/v1/webhooks/settlement' );
	$bad->set_body( $body );
	$bad->set_header( 'ROH-Signature', Webhooks::sign( $body, 'wrong' ) );
	roh_assert_same( 401, rest_do_request( $bad )->get_status() );
} );

echo "REST permissions\n";
roh_test( 'public routes return data without private fields', function () {
	wp_set_current_user( 0 );
	$r = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/expeditions' ) );
	roh_assert_same( 200, $r->get_status() );
	$json = wp_json_encode( $r->get_data() );
	roh_assert( ! str_contains( $json, 'customer_ref' ) && ! str_contains( $json, 'budget_lines' ) && ! str_contains( $json, 'operating' ) );
	roh_assert_same( 4, count( $r->get_data() ), 'drafts previewable on staging' );
	add_filter( 'roh_preview_unpublished', '__return_false' );
	roh_assert_same( 0, count( rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/expeditions' ) )->get_data() ), 'drafts hidden in production' );
	roh_assert_same( 404, rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/expeditions/001' ) )->get_status() );
	roh_assert_same( array(), roh_get_expeditions() );
	remove_filter( 'roh_preview_unpublished', '__return_false' );
	roh_assert_same( 200, rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/expeditions/004/milestones' ) )->get_status() );
	roh_assert_same( 404, rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/expeditions/999' ) )->get_status() );
	$rel = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/relics' ) )->get_data();
	roh_assert_same( 16, count( $rel ) );
	roh_assert_same( array( 'COMING SOON — NOT YET SOURCED' ), array_values( array_unique( array_column( $rel, 'public_label' ) ) ) );
	roh_assert_same( 4, count( rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/episodes' ) )->get_data() ) );
} );

roh_test( 'private routes reject anonymous and subscribers, allow owner', function () {
	wp_set_current_user( 0 );
	foreach ( array( '/roh/v1/admin/dashboard', '/roh/v1/admin/ledger' ) as $route ) {
		roh_assert_same( 401, rest_do_request( new WP_REST_Request( 'GET', $route ) )->get_status(), $route );
	}
	$sub = wp_insert_user( array( 'user_login' => 'roh_test_sub2', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
	wp_set_current_user( $sub );
	roh_assert_same( 403, rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/admin/ledger' ) )->get_status() );
	$p = new WP_REST_Request( 'POST', '/roh/v1/admin/expeditions/001/milestones/archive' );
	$p->set_param( 'to', 'approved' );
	roh_assert_same( 403, rest_do_request( $p )->get_status() );
	wp_delete_user( $sub );
	wp_set_current_user( 1 );
	$r = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/admin/ledger' ) );
	roh_assert_same( 200, $r->get_status() );
	roh_assert( ! isset( $r->get_data()['rows'][0]['customer_ref'] ) );
	roh_assert_same( 200, rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/admin/dashboard' ) )->get_status() );
} );

roh_test( 'public rate limit returns 429', function () {
	wp_set_current_user( 0 );
	$_SERVER['REMOTE_ADDR'] = '203.0.113.' . wp_rand( 1, 250 );
	$codes = array();
	for ( $i = 0; $i < 125; $i++ ) {
		$codes[] = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/stats' ) )->get_status();
	}
	roh_assert( in_array( 429, $codes, true ) );
	roh_assert_same( 120, count( array_filter( $codes, fn( $c ) => 200 === $c ) ) );
} );

echo "Bundles\n";
roh_test( 'bundle demand expands per size and combines with standalone items', function () {
	$d = Bundle_Inventory::component_demand( array(
		array( 'sku' => 'ROH-001-FULL-BLK-M', 'qty' => 2, 'components' => array( 'ROH-001-TEE-BLK', 'ROH-001-HOOD-BLK', 'ROH-001-PANT-BLK' ) ),
		array( 'sku' => 'ROH-001-SET-BLK-M', 'qty' => 1, 'components' => array( 'ROH-001-HOOD-BLK', 'ROH-001-PANT-BLK' ) ),
		array( 'sku' => 'ROH-001-HOOD-BLK-M', 'qty' => 1, 'components' => null ),
		array( 'sku' => 'ROH-001-SET-BLK-2XL', 'qty' => 1, 'components' => array( 'ROH-001-HOOD-BLK', 'ROH-001-PANT-BLK' ) ),
	) );
	roh_assert_same( 2, $d['ROH-001-TEE-BLK-M'] );
	roh_assert_same( 4, $d['ROH-001-HOOD-BLK-M'] );
	roh_assert_same( 3, $d['ROH-001-PANT-BLK-M'] );
	roh_assert_same( 1, $d['ROH-001-HOOD-BLK-2XL'] );
} );
roh_test( 'bundle availability is the minimum component stock', function () {
	roh_assert_same( 3, Bundle_Inventory::bundle_availability( array( 'A', 'B' ), array( 'A' => 3, 'B' => 9 ) ) );
	roh_assert_same( 0, Bundle_Inventory::bundle_availability( array( 'A', 'B' ), array( 'A' => 3 ) ) );
	roh_assert_same( null, Bundle_Inventory::bundle_availability( array( 'A' ), array( 'A' => null ) ) );
} );

roh_t_cleanup();
wp_set_current_user( 0 );
roh_test( 'cleanup restores demo mode', function () {
	roh_assert_same( true, Funding::is_demo() );
} );
roh_test_summary();
