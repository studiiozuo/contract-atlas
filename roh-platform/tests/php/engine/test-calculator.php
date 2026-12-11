<?php
/**
 * Pure unit tests for Money and Allocation_Calculator (no WordPress needed).
 * Run: php tests/php/engine/test-calculator.php
 */
define( 'ROH_PURE_TEST', true );
require __DIR__ . '/../lib/assert.php';
$inc = __DIR__ . '/../../../wordpress/plugins/roh-expedition-engine/includes/';
require $inc . 'class-money.php';
require $inc . 'class-allocation-calculator.php';

use ROH\Engine\Money;
use ROH\Engine\Allocation_Calculator as Calc;

echo "Money\n";
roh_test( 'to_minor parses decimal strings without float drift', function () {
	roh_assert_same( 4500, Money::to_minor( '45.00' ) );
	roh_assert_same( 1999, Money::to_minor( '19.99' ) );
	roh_assert_same( 1, Money::to_minor( '0.005' ) );
	roh_assert_same( -1050, Money::to_minor( '-10.5' ) );
	roh_assert_same( 4500, Money::to_minor( '4500', 'JPY' ) );
	roh_assert_same( 3000, Money::to_minor( 30.0 ) );
} );
roh_test( 'format', function () {
	roh_assert_same( '$1,500', Money::format( 150000 ) );
	roh_assert_same( '$12.34', Money::format( 1234 ) );
	roh_assert_same( '-$0.05', Money::format( -5 ) );
} );
roh_test( 'prorate sums exactly and is deterministic', function () {
	$p = Money::prorate( 100, array( 1 => 1, 2 => 1, 3 => 1 ) );
	roh_assert_same( 100, array_sum( $p ) );
	roh_assert_same( array( 1 => 34, 2 => 33, 3 => 33 ), $p );
	roh_assert_same( array( 7 => 0, 8 => 0 ), Money::prorate( 0, array( 7 => 5, 8 => 5 ) ) );
	roh_assert_same( -100, array_sum( Money::prorate( -100, array( 1 => 3, 2 => 7 ) ) ) );
	roh_assert_same( 10, array_sum( Money::prorate( 10, array( 1 => 0, 2 => 0 ) ) ) );
} );
roh_test( 'apply_bp floors', function () {
	roh_assert_same( 6999, Money::apply_bp( 9999, 7000 ) );
	roh_assert_same( 0, Money::apply_bp( 0, 7000 ) );
} );

/** Worked example used in docs/FINANCIAL_MODEL.md. */
function roh_example_order( array $over = array() ): array {
	return array_merge(
		array(
			'order_id'         => 1001,
			'currency'         => 'USD',
			'payment_state'    => 'paid',
			'fulfilled'        => false,
			'chargeback'       => false,
			'chargeback_fee'   => 0,
			'processing_fee'   => null,
			'shipping_charged' => 0,
			'shipping_actual'  => null,
			'lines'            => array(
				array( 'line_id' => 1, 'expedition_id' => '001', 'product_id' => 11, 'sku' => 'ROH-001-TEE-BLK-M', 'qty' => 1, 'subtotal' => 4500, 'total' => 4050, 'refunded_amount' => 0, 'refunded_qty' => 0, 'unit_cost' => 1400, 'cost_is_estimate' => true ),
				array( 'line_id' => 2, 'expedition_id' => '002', 'product_id' => 22, 'sku' => 'ROH-002-HOOD-BLK-L', 'qty' => 1, 'subtotal' => 8500, 'total' => 7650, 'refunded_amount' => 0, 'refunded_qty' => 0, 'unit_cost' => 2800, 'cost_is_estimate' => true ),
			),
		),
		$over
	);
}

echo "Allocation_Calculator\n";
$calc = new Calc( array( 'reserve_bp' => 500, 'fee_estimate_bp' => 290, 'fee_estimate_fixed' => 30, 'fulfillment_per_order' => 250, 'fulfillment_per_item' => 100 ) );

roh_test( 'two-collection order: itemised worked example', function () use ( $calc ) {
	$r = $calc->calculate( roh_example_order() );
	// Order fee: 11700 * 2.9% = 339.3 -> 339 + 30 = 369, split 4050:7650 -> 128 / 241 (largest remainder).
	// Fulfillment: 250 + 2*100 = 450, split -> 156 / 294.
	$tee = $r[1];
	roh_assert_same( 4500, $tee['gross_revenue'] );
	roh_assert_same( 450, $tee['discounts'] );
	roh_assert_same( 1400, $tee['production_cost'] );
	roh_assert_same( 369, $tee['processing_fee'] + $r[2]['processing_fee'] );
	roh_assert_same( 450, $tee['fulfillment_cost'] + $r[2]['fulfillment_cost'] );
	roh_assert_same( 128, $tee['processing_fee'] );
	roh_assert_same( 156, $tee['fulfillment_cost'] );
	// pre-reserve = 4050 - 1400 - 128 - 156 = 2366; reserve 5% = 118; net 2248; 70% = 1573 (floor 1573.6)
	roh_assert_same( 118, $tee['reserve_amount'] );
	roh_assert_same( 2248, $tee['net_contribution'] );
	roh_assert_same( 1573, $tee['expedition_allocation'] );
	roh_assert_same( 675, $tee['operating_allocation'] );
	roh_assert_same( '001', $tee['expedition_id'] );
	roh_assert_same( '002', $r[2]['expedition_id'] );
	foreach ( $r as $s ) {
		roh_assert_same( array(), Calc::check_invariants( $s ) );
	}
} );

roh_test( 'unpaid / failed orders allocate nothing', function () use ( $calc ) {
	foreach ( array( 'unpaid', 'failed', 'cancelled' ) as $state ) {
		$r = $calc->calculate( roh_example_order( array( 'payment_state' => $state ) ) );
		roh_assert_same( 0, $r[1]['expedition_allocation'] + $r[2]['expedition_allocation'] + $r[1]['gross_revenue'], $state );
	}
} );

roh_test( 'partial refund of the tee before shipping reduces revenue and production cost', function () use ( $calc ) {
	$o = roh_example_order();
	$o['lines'][0]['refunded_amount'] = 4050;
	$o['lines'][0]['refunded_qty']    = 1;
	$r = $calc->calculate( $o );
	roh_assert_same( 4050, $r[1]['refunds'] );
	roh_assert_same( 0, $r[1]['production_cost'] );
	roh_assert_same( 0, $r[1]['expedition_allocation'] );
	roh_assert( $r[1]['net_contribution'] < 0, 'fees remain so tee line is negative' );
	roh_assert_same( $r[1]['net_contribution'], $r[1]['operating_allocation'], 'operating absorbs loss' );
	roh_assert( $r[2]['expedition_allocation'] > 0, 'hoodie line still contributes' );
	roh_assert_same( array(), Calc::check_invariants( $r[1] ) );
} );

roh_test( 'refund after shipping keeps production cost', function () use ( $calc ) {
	$o = roh_example_order( array( 'fulfilled' => true ) );
	$o['lines'][1]['refunded_amount'] = 7650;
	$o['lines'][1]['refunded_qty']    = 1;
	$r = $calc->calculate( $o );
	roh_assert_same( 2800, $r[2]['production_cost'] );
	roh_assert_same( 0, $r[2]['expedition_allocation'] );
} );

roh_test( 'chargeback zeroes revenue, adds dispute fee, never makes allocation negative', function () use ( $calc ) {
	$r = $calc->calculate( roh_example_order( array( 'chargeback' => true, 'chargeback_fee' => 1500, 'fulfilled' => true ) ) );
	roh_assert_same( 4050, $r[1]['refunds'] );
	roh_assert_same( 0, $r[1]['expedition_allocation'] );
	roh_assert_same( 0, $r[2]['expedition_allocation'] );
	roh_assert_same( 369 + 1500, $r[1]['processing_fee'] + $r[2]['processing_fee'] );
} );

roh_test( 'actual gateway fee and shipping subsidy replace estimates', function () use ( $calc ) {
	$r = $calc->calculate( roh_example_order( array( 'processing_fee' => 400, 'shipping_charged' => 500, 'shipping_actual' => 900, 'fulfillment_actual' => 300 ) ) );
	roh_assert_same( 400, $r[1]['processing_fee'] + $r[2]['processing_fee'] );
	roh_assert_same( 700, $r[1]['fulfillment_cost'] + $r[2]['fulfillment_cost'], '300 actual + 400 subsidy' );
} );

roh_test( 'non-ROH lines absorb their share of fees but are not recorded', function () use ( $calc ) {
	$o            = roh_example_order();
	$o['lines'][] = array( 'line_id' => 3, 'expedition_id' => null, 'qty' => 1, 'subtotal' => 1000, 'total' => 1000, 'refunded_amount' => 0, 'refunded_qty' => 0, 'unit_cost' => 0 );
	$r            = $calc->calculate( $o );
	roh_assert( ! isset( $r[3] ) );
	roh_assert( $r[1]['processing_fee'] + $r[2]['processing_fee'] < 369 + 29 );
} );

roh_test( 'missing unit cost falls back to estimate and is flagged', function () use ( $calc ) {
	$o = roh_example_order();
	$o['lines'][0]['unit_cost'] = null;
	$r = $calc->calculate( $o );
	roh_assert_same( 1620, $r[1]['production_cost'], '40% of 4050' );
	roh_assert_same( true, $r[1]['cost_is_estimate'] );
} );

roh_test( 'per-expedition allocation override', function () {
	$c = new Calc( array( 'allocation_bp_by_exp' => array( '004' => 5000 ) ) );
	roh_assert_same( 5000, $c->allocation_bp( '004' ) );
	roh_assert_same( 7000, $c->allocation_bp( '001' ) );
} );

roh_test( 'randomised invariants hold', function () use ( $calc ) {
	mt_srand( 42 );
	for ( $i = 0; $i < 500; $i++ ) {
		$lines = array();
		for ( $l = 1; $l <= mt_rand( 1, 4 ); $l++ ) {
			$sub     = mt_rand( 100, 40000 );
			$tot     = $sub - mt_rand( 0, intdiv( $sub, 3 ) );
			$qty     = mt_rand( 1, 3 );
			$lines[] = array( 'line_id' => $l, 'expedition_id' => sprintf( '%03d', mt_rand( 1, 4 ) ), 'qty' => $qty, 'subtotal' => $sub, 'total' => $tot, 'refunded_amount' => mt_rand( 0, 1 ) ? 0 : mt_rand( 0, $tot ), 'refunded_qty' => mt_rand( 0, $qty ), 'unit_cost' => mt_rand( 0, 1 ) ? null : mt_rand( 0, 3000 ) );
		}
		$r = $calc->calculate( array( 'payment_state' => 'paid', 'fulfilled' => (bool) mt_rand( 0, 1 ), 'chargeback' => ! mt_rand( 0, 9 ), 'chargeback_fee' => 1500, 'lines' => $lines ) );
		foreach ( $r as $s ) {
			$e = Calc::check_invariants( $s );
			roh_assert_same( array(), $e, "iteration {$i}" );
		}
	}
} );

roh_test_summary();
