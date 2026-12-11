<?php
/**
 * WooCommerce integration: converts WC_Order objects into normalised snapshots and keeps the
 * ledger in sync on every relevant order event. Loaded only when WooCommerce is active.
 *
 * Payments: ROH never touches card data. Payment capture and gateway webhooks are handled by the
 * official WooCommerce Stripe Gateway; ROH reacts to the resulting WooCommerce order events.
 * Repeated/duplicate events are harmless because Ledger::sync_order() posts deltas only.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class WooCommerce_Adapter {

	public static function init(): void {
		add_action( 'woocommerce_order_status_changed', array( __CLASS__, 'on_status_changed' ), 20, 4 );
		add_action( 'woocommerce_order_refunded', array( __CLASS__, 'on_refund' ), 20, 2 );
		add_action( 'woocommerce_payment_complete', array( __CLASS__, 'on_payment_complete' ), 20, 1 );
		add_action( 'woocommerce_checkout_create_order_line_item', array( __CLASS__, 'stamp_line_item' ), 10, 4 );
		add_action( 'woocommerce_checkout_order_created', array( Attribution::class, 'save_to_order' ), 10, 1 );
		Bundle_Inventory::init();
	}

	/** Persist expedition_id on each line at checkout so later product edits never re-attribute history. */
	public static function stamp_line_item( $item, $cart_item_key, $values, $order ): void {
		$product = $item->get_product();
		if ( ! $product ) {
			return;
		}
		$exp = self::product_meta( $product, '_roh_expedition_id' );
		if ( '' !== $exp ) {
			$item->add_meta_data( '_roh_expedition_id', $exp, true );
			$cost = self::product_meta( $product, '_roh_production_cost' );
			if ( '' !== $cost ) {
				$item->add_meta_data( '_roh_unit_cost', (int) $cost, true );
				$item->add_meta_data( '_roh_cost_is_estimate', self::product_meta( $product, '_roh_cost_is_estimate' ) ? 1 : 0, true );
			}
		}
	}

	private static function product_meta( $product, string $key ): string {
		$v = $product->get_meta( $key, true );
		if ( ( '' === $v || null === $v ) && $product->get_parent_id() ) {
			$parent = wc_get_product( $product->get_parent_id() );
			$v      = $parent ? $parent->get_meta( $key, true ) : '';
		}
		return (string) $v;
	}

	public static function on_status_changed( $order_id, $from, $to, $order = null ): void {
		self::sync( (int) $order_id, "wc:status:{$from}>{$to}" );
	}

	public static function on_refund( $order_id, $refund_id ): void {
		self::sync( (int) $order_id, "wc:refund:{$refund_id}" );
	}

	public static function on_payment_complete( $order_id ): void {
		self::sync( (int) $order_id, 'wc:payment_complete' );
	}

	public static function sync( int $order_id, string $source ): array {
		$order = wc_get_order( $order_id );
		if ( ! $order || ! is_a( $order, 'WC_Order' ) || is_a( $order, 'WC_Order_Refund' ) ) {
			return array();
		}
		return Ledger::sync_order( self::snapshot( $order ), $source );
	}

	/**
	 * Build the normalised snapshot. Amounts exclude tax: collected tax is not ROH revenue.
	 */
	public static function snapshot( \WC_Order $order ): array {
		$currency = $order->get_currency();
		$status   = $order->get_status();
		$settings = Settings::all();
		$paid     = in_array( $status, (array) $settings['settled_order_statuses'], true ) && null !== $order->get_date_paid();
		// A fully refunded order stays "paid" so the refund is posted as a refund (fees are kept).
		if ( 'refunded' === $status && null !== $order->get_date_paid() ) {
			$paid = true;
		}
		$chargeback = (bool) $order->get_meta( '_roh_chargeback', true );
		if ( $chargeback && null !== $order->get_date_paid() ) {
			$paid = true;
		}
		$state = $paid ? 'paid' : ( in_array( $status, array( 'failed' ), true ) ? 'failed' : ( in_array( $status, array( 'cancelled' ), true ) ? 'cancelled' : 'unpaid' ) );

		$lines = array();
		foreach ( $order->get_items( 'line_item' ) as $item_id => $item ) {
			$exp = (string) $item->get_meta( '_roh_expedition_id', true );
			if ( '' === $exp && $item->get_product() ) {
				$exp = self::product_meta( $item->get_product(), '_roh_expedition_id' );
			}
			$unit_cost = $item->get_meta( '_roh_unit_cost', true );
			$lines[]   = array(
				'line_id'          => (int) $item_id,
				'expedition_id'    => '' === $exp ? null : $exp,
				'product_id'       => (int) ( $item->get_variation_id() ?: $item->get_product_id() ),
				'sku'              => $item->get_product() ? (string) $item->get_product()->get_sku() : '',
				'qty'              => (int) $item->get_quantity(),
				'subtotal'         => Money::to_minor( (string) $item->get_subtotal(), $currency ),
				'total'            => Money::to_minor( (string) $item->get_total(), $currency ),
				'refunded_amount'  => Money::to_minor( (string) abs( (float) $order->get_total_refunded_for_item( $item_id ) ), $currency ),
				'refunded_qty'     => abs( (int) $order->get_qty_refunded_for_item( $item_id ) ),
				'unit_cost'        => '' === $unit_cost ? null : (int) $unit_cost,
				'cost_is_estimate' => (bool) $item->get_meta( '_roh_cost_is_estimate', true ),
			);
		}

		// Actual gateway fee: the WooCommerce Stripe Gateway stores it as order meta (_stripe_fee, major units).
		$fee_meta = $order->get_meta( '_stripe_fee', true );
		$fee      = '' === $fee_meta ? null : Money::to_minor( (string) $fee_meta, $currency );
		$ship_act = $order->get_meta( '_roh_shipping_actual', true );
		$ful_act  = $order->get_meta( '_roh_fulfillment_actual', true );
		$email    = (string) $order->get_billing_email();

		return array(
			'order_id'           => $order->get_id(),
			'currency'           => $currency,
			'payment_state'      => $state,
			'fulfilled'          => in_array( $status, (array) $settings['fulfilled_order_statuses'], true ) || (bool) $order->get_meta( '_roh_shipped', true ),
			'chargeback'         => $chargeback,
			'chargeback_fee'     => (int) $order->get_meta( '_roh_chargeback_fee', true ),
			'processing_fee'     => $fee,
			'shipping_charged'   => Money::to_minor( (string) $order->get_shipping_total(), $currency ),
			'shipping_actual'    => '' === $ship_act ? null : (int) $ship_act,
			'fulfillment_actual' => '' === $ful_act ? null : (int) $ful_act,
			'customer_id'        => (int) $order->get_customer_id(),
			'customer_ref'       => '' === $email ? '' : roh_customer_ref( $email ),
			'is_demo'            => (bool) $order->get_meta( '_roh_is_demo', true ),
			'lines'              => $lines,
		);
	}
}
