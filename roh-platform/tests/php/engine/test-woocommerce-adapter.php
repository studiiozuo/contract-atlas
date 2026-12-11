<?php
/**
 * WooCommerce_Adapter::snapshot() mapping test using minimal stand-ins for WC_Order / line items.
 * Real WooCommerce could not be installed in the build environment (wordpress.org blocked), so this
 * verifies the mapping logic only; re-run the sandbox checkout checklist in docs/DEPLOYMENT.md on staging.
 *
 * Usage: php tests/php/engine/test-woocommerce-adapter.php /path/to/wordpress
 */
$root = rtrim( $argv[1] ?? '', '/' );
$_SERVER['HTTP_HOST'] = 'localhost:8080';
require $root . '/wp-load.php';
require __DIR__ . '/../lib/assert.php';

if ( class_exists( 'WooCommerce' ) ) {
	echo "WooCommerce is active: stand-in test skipped (use real sandbox orders instead).\n";
	exit( 0 );
}

// ---- Minimal stand-ins (only the methods the adapter calls) ----
class ROH_Stub_Product {
	public function __construct( public string $sku, public array $meta = array(), public int $parent = 0 ) {}
	public function get_sku() { return $this->sku; }
	public function get_meta( $k, $single = true ) { return $this->meta[ $k ] ?? ''; }
	public function get_parent_id() { return $this->parent; }
}
class ROH_Stub_Item {
	public function __construct( public array $d ) {}
	public function get_meta( $k, $single = true ) { return $this->d['meta'][ $k ] ?? ''; }
	public function get_product() { return $this->d['product']; }
	public function get_variation_id() { return $this->d['variation_id'] ?? 0; }
	public function get_product_id() { return $this->d['product_id'] ?? 0; }
	public function get_quantity() { return $this->d['qty']; }
	public function get_subtotal() { return $this->d['subtotal']; }
	public function get_total() { return $this->d['total']; }
}
class WC_Order {
	public function __construct( public array $d ) {}
	public function get_currency() { return 'USD'; }
	public function get_status() { return $this->d['status']; }
	public function get_date_paid() { return $this->d['paid'] ? new DateTime() : null; }
	public function get_meta( $k, $single = true ) { return $this->d['meta'][ $k ] ?? ''; }
	public function get_items( $type = 'line_item' ) { return $this->d['items']; }
	public function get_total_refunded_for_item( $id ) { return $this->d['refunds'][ $id ] ?? 0; }
	public function get_qty_refunded_for_item( $id ) { return -1 * ( $this->d['refund_qty'][ $id ] ?? 0 ); }
	public function get_shipping_total() { return $this->d['shipping'] ?? '0'; }
	public function get_billing_email() { return 'Buyer@Example.com '; }
	public function get_customer_id() { return 42; }
	public function get_id() { return 555; }
}

use ROH\Engine\WooCommerce_Adapter;

function roh_stub_order( array $over = array() ): WC_Order {
	return new WC_Order( array_merge( array(
		'status' => 'processing',
		'paid'   => true,
		'meta'   => array( '_stripe_fee' => '3.69' ),
		'items'  => array(
			11 => new ROH_Stub_Item( array( 'product' => new ROH_Stub_Product( 'ROH-001-TEE-BLK-M' ), 'variation_id' => 101, 'product_id' => 100, 'qty' => 1, 'subtotal' => '45.00', 'total' => '40.5', 'meta' => array( '_roh_expedition_id' => '001', '_roh_unit_cost' => 1400, '_roh_cost_is_estimate' => 1 ) ) ),
			12 => new ROH_Stub_Item( array( 'product' => new ROH_Stub_Product( 'OTHER-1' ), 'product_id' => 200, 'qty' => 2, 'subtotal' => '10.00', 'total' => '10.00', 'meta' => array() ) ),
		),
		'shipping' => '5.00',
	), $over ) );
}

echo "WooCommerce_Adapter::snapshot (stand-ins)\n";
roh_test( 'maps amounts to minor units, ex-tax, and reads stamped expedition ids', function () {
	$s = WooCommerce_Adapter::snapshot( roh_stub_order() );
	roh_assert_same( 'paid', $s['payment_state'] );
	roh_assert_same( 369, $s['processing_fee'], 'actual Stripe fee from _stripe_fee' );
	roh_assert_same( 500, $s['shipping_charged'] );
	roh_assert_same( 4500, $s['lines'][0]['subtotal'] );
	roh_assert_same( 4050, $s['lines'][0]['total'] );
	roh_assert_same( '001', $s['lines'][0]['expedition_id'] );
	roh_assert_same( 1400, $s['lines'][0]['unit_cost'] );
	roh_assert_same( 101, $s['lines'][0]['product_id'], 'variation id preferred' );
	roh_assert_same( null, $s['lines'][1]['expedition_id'], 'non-ROH line' );
	roh_assert_same( roh_customer_ref( 'buyer@example.com' ), $s['customer_ref'], 'email normalised before hashing' );
	roh_assert( ! str_contains( wp_json_encode( $s ), 'example.com' ), 'no raw email in snapshot' );
} );
roh_test( 'refund amounts and quantities are read as positive values', function () {
	$s = WooCommerce_Adapter::snapshot( roh_stub_order( array( 'status' => 'refunded', 'refunds' => array( 11 => -40.5 ), 'refund_qty' => array( 11 => 1 ) ) ) );
	roh_assert_same( 'paid', $s['payment_state'], 'refunded orders stay paid so the refund is posted' );
	roh_assert_same( 4050, $s['lines'][0]['refunded_amount'] );
	roh_assert_same( 1, $s['lines'][0]['refunded_qty'] );
} );
roh_test( 'unpaid / failed / cancelled states', function () {
	roh_assert_same( 'unpaid', WooCommerce_Adapter::snapshot( roh_stub_order( array( 'status' => 'pending', 'paid' => false ) ) )['payment_state'] );
	roh_assert_same( 'failed', WooCommerce_Adapter::snapshot( roh_stub_order( array( 'status' => 'failed', 'paid' => false ) ) )['payment_state'] );
	roh_assert_same( 'cancelled', WooCommerce_Adapter::snapshot( roh_stub_order( array( 'status' => 'cancelled', 'paid' => false ) ) )['payment_state'] );
	roh_assert_same( 'unpaid', WooCommerce_Adapter::snapshot( roh_stub_order( array( 'status' => 'on-hold', 'paid' => false ) ) )['payment_state'], 'on-hold (e.g. bank transfer) is not paid' );
} );
roh_test( 'completed status marks fulfilled; chargeback meta honoured', function () {
	$s = WooCommerce_Adapter::snapshot( roh_stub_order( array( 'status' => 'completed', 'meta' => array( '_roh_chargeback' => 1, '_roh_chargeback_fee' => 1500 ) ) ) );
	roh_assert_same( true, $s['fulfilled'] );
	roh_assert_same( true, $s['chargeback'] );
	roh_assert_same( 1500, $s['chargeback_fee'] );
	roh_assert_same( null, $s['processing_fee'], 'no actual fee -> estimate used by calculator' );
} );
roh_test( 'falls back to parent product expedition id when line meta missing', function () {
	$parent_id = wp_insert_post( array( 'post_type' => 'post', 'post_title' => 'roh stub parent', 'post_status' => 'draft' ) );
	// The adapter calls wc_get_product() for the parent; provide a stand-in only for this test.
	if ( ! function_exists( 'wc_get_product' ) ) {
		function wc_get_product( $id ) { return new ROH_Stub_Product( 'PARENT', array( '_roh_expedition_id' => '003' ) ); }
	}
	$item = new ROH_Stub_Item( array( 'product' => new ROH_Stub_Product( 'ROH-003-TEE-BLK-S', array(), $parent_id ), 'qty' => 1, 'subtotal' => '45', 'total' => '45', 'meta' => array() ) );
	$s    = WooCommerce_Adapter::snapshot( roh_stub_order( array( 'items' => array( 21 => $item ) ) ) );
	roh_assert_same( '003', $s['lines'][0]['expedition_id'] );
	wp_delete_post( $parent_id, true );
} );
roh_test_summary();
