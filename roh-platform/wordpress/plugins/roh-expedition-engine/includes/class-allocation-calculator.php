<?php
/**
 * Pure financial allocation calculator.
 *
 * Given a normalised order snapshot it returns the TARGET cumulative ledger state of every
 * expedition line. The ledger then posts only the difference between that target and what is
 * already recorded, which makes processing idempotent and turns refunds, chargebacks and
 * cancellations into negative delta entries (see Ledger::sync_order()).
 *
 * All amounts are integer minor units. This class has no WordPress dependency so it can be
 * unit-tested in isolation.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || defined( 'ROH_PURE_TEST' ) || exit;

final class Allocation_Calculator {

	public const AMOUNT_FIELDS = array(
		'gross_revenue',
		'discounts',
		'refunds',
		'production_cost',
		'processing_fee',
		'fulfillment_cost',
		'reserve_amount',
		'net_contribution',
		'expedition_allocation',
		'operating_allocation',
	);

	/** @var array<string,mixed> */
	private array $settings;

	/**
	 * @param array<string,mixed> $settings {
	 *   @type int   $allocation_bp          Default expedition share of positive contribution (7000 = 70%).
	 *   @type array $allocation_bp_by_exp   Per-expedition overrides, e.g. ['004' => 6500].
	 *   @type int   $reserve_bp             Operating reserve held back from positive contribution.
	 *   @type int   $fee_estimate_bp        Payment fee estimate (basis points) when the actual fee is unknown.
	 *   @type int   $fee_estimate_fixed     Fixed fee estimate per paid order.
	 *   @type int   $fulfillment_per_order  Pick/pack estimate per order when actual is unknown.
	 *   @type int   $fulfillment_per_item   Packaging estimate per unit.
	 *   @type int   $fallback_cost_bp       Production cost estimate as share of line total when no unit cost is set.
	 * }
	 */
	public function __construct( array $settings = array() ) {
		$this->settings = array_merge( self::defaults(), $settings );
	}

	public static function defaults(): array {
		return array(
			'allocation_bp'         => 7000,
			'allocation_bp_by_exp'  => array(),
			'reserve_bp'            => 500,
			'fee_estimate_bp'       => 290,
			'fee_estimate_fixed'    => 30,
			'fulfillment_per_order' => 250,
			'fulfillment_per_item'  => 100,
			'fallback_cost_bp'      => 4000,
		);
	}

	public function allocation_bp( ?string $expedition_id ): int {
		$by = (array) $this->settings['allocation_bp_by_exp'];
		$bp = null !== $expedition_id && isset( $by[ $expedition_id ] ) ? (int) $by[ $expedition_id ] : (int) $this->settings['allocation_bp'];
		return max( 0, min( 10000, $bp ) );
	}

	/**
	 * @param array<string,mixed> $order Normalised order snapshot. Keys:
	 *   order_id, currency, payment_state (paid|unpaid|failed|cancelled), fulfilled (bool),
	 *   chargeback (bool), chargeback_fee (int), processing_fee (int|null actual gateway fee),
	 *   shipping_charged (int), shipping_actual (int|null), fulfillment_actual (int|null),
	 *   lines: list of [line_id, expedition_id|null, product_id, sku, qty, subtotal, total,
	 *                   refunded_amount, refunded_qty, unit_cost|null].
	 * @return array<int,array<string,mixed>> Target state keyed by line_id (expedition lines only).
	 */
	public function calculate( array $order ): array {
		$lines   = array_values( (array) ( $order['lines'] ?? array() ) );
		$paid    = 'paid' === ( $order['payment_state'] ?? 'unpaid' );
		$cb      = ! empty( $order['chargeback'] );
		$shipped = ! empty( $order['fulfilled'] );
		$out     = array();

		// Order-level figures shared across lines.
		$line_totals   = array();
		$total_qty     = 0;
		$fully_refunded = true;
		foreach ( $lines as $line ) {
			$id                 = (int) $line['line_id'];
			$line_totals[ $id ] = max( 0, (int) $line['total'] );
			$total_qty         += max( 0, (int) $line['qty'] );
			if ( (int) ( $line['refunded_amount'] ?? 0 ) < (int) $line['total'] ) {
				$fully_refunded = false;
			}
		}
		if ( $cb ) {
			$fully_refunded = true;
		}

		$order_fee         = 0;
		$order_fulfillment = 0;
		if ( $paid ) {
			$order_paid_total = array_sum( $line_totals ) + max( 0, (int) ( $order['shipping_charged'] ?? 0 ) );
			if ( isset( $order['processing_fee'] ) && null !== $order['processing_fee'] ) {
				$order_fee = max( 0, (int) $order['processing_fee'] );
			} else {
				$order_fee = Money::apply_bp( $order_paid_total, (int) $this->settings['fee_estimate_bp'] ) + (int) $this->settings['fee_estimate_fixed'];
			}
			// Gateways generally keep the original fee on refunds; disputes add a fee.
			$order_fee += $cb ? max( 0, (int) ( $order['chargeback_fee'] ?? 0 ) ) : 0;

			// Fulfillment is incurred when shipped, or expected when paid and not fully refunded.
			if ( $shipped || ! $fully_refunded ) {
				if ( isset( $order['fulfillment_actual'] ) && null !== $order['fulfillment_actual'] ) {
					$order_fulfillment = max( 0, (int) $order['fulfillment_actual'] );
				} else {
					$order_fulfillment = (int) $this->settings['fulfillment_per_order'] + $total_qty * (int) $this->settings['fulfillment_per_item'];
				}
				if ( isset( $order['shipping_actual'] ) && null !== $order['shipping_actual'] ) {
					$order_fulfillment += max( 0, (int) $order['shipping_actual'] - max( 0, (int) ( $order['shipping_charged'] ?? 0 ) ) );
				}
			}
		}

		$fee_split  = Money::prorate( $order_fee, $line_totals );
		$ful_split  = Money::prorate( $order_fulfillment, $line_totals );

		foreach ( $lines as $line ) {
			$id     = (int) $line['line_id'];
			$exp_id = isset( $line['expedition_id'] ) && '' !== (string) $line['expedition_id'] ? (string) $line['expedition_id'] : null;
			if ( null === $exp_id ) {
				continue; // Not an ROH expedition product: never allocated.
			}
			$state = array_fill_keys( self::AMOUNT_FIELDS, 0 );
			$state['cost_is_estimate'] = false;

			if ( $paid ) {
				$qty      = max( 0, (int) $line['qty'] );
				$subtotal = max( 0, (int) $line['subtotal'] );
				$total    = max( 0, min( $subtotal, (int) $line['total'] ) );
				$refunded = $cb ? $total : max( 0, min( $total, (int) ( $line['refunded_amount'] ?? 0 ) ) );
				$ref_qty  = $cb ? $qty : max( 0, min( $qty, (int) ( $line['refunded_qty'] ?? 0 ) ) );

				// Units actually produced: everything once shipped; otherwise refunded units are assumed restocked/unmade.
				$units_costed = $shipped ? $qty : $qty - $ref_qty;
				if ( ! $shipped && $refunded >= $total ) {
					$units_costed = 0;
				}

				if ( isset( $line['unit_cost'] ) && null !== $line['unit_cost'] ) {
					$production = $units_costed * max( 0, (int) $line['unit_cost'] );
					$state['cost_is_estimate'] = ! empty( $line['cost_is_estimate'] );
				} else {
					$production = $qty > 0 ? intdiv( Money::apply_bp( $total, (int) $this->settings['fallback_cost_bp'] ) * $units_costed, $qty ) : 0;
					$state['cost_is_estimate'] = true;
				}

				$state['gross_revenue']    = $subtotal;
				$state['discounts']        = $subtotal - $total;
				$state['refunds']          = $refunded;
				$state['production_cost']  = $production;
				$state['processing_fee']   = $fee_split[ $id ] ?? 0;
				$state['fulfillment_cost'] = $ful_split[ $id ] ?? 0;

				$pre_reserve = $total - $refunded - $production - $state['processing_fee'] - $state['fulfillment_cost'];
				$reserve     = $pre_reserve > 0 ? Money::apply_bp( $pre_reserve, (int) $this->settings['reserve_bp'] ) : 0;
				$net         = $pre_reserve - $reserve;
				$exp_alloc   = $net > 0 ? Money::apply_bp( $net, $this->allocation_bp( $exp_id ) ) : 0;

				$state['reserve_amount']        = $reserve;
				$state['net_contribution']      = $net;
				$state['expedition_allocation'] = $exp_alloc;
				$state['operating_allocation']  = $net - $exp_alloc;
			}

			$state['line_id']       = $id;
			$state['expedition_id'] = $exp_id;
			$state['product_id']    = (int) ( $line['product_id'] ?? 0 );
			$state['sku']           = (string) ( $line['sku'] ?? '' );
			$state['quantity']      = (int) ( $line['qty'] ?? 0 );
			$out[ $id ]             = $state;
		}
		return $out;
	}

	/**
	 * Sanity invariant used by tests and the reconciliation report.
	 */
	public static function check_invariants( array $state ): array {
		$errors = array();
		$net    = $state['gross_revenue'] - $state['discounts'] - $state['refunds'] - $state['production_cost']
			- $state['processing_fee'] - $state['fulfillment_cost'] - $state['reserve_amount'];
		if ( $net !== $state['net_contribution'] ) {
			$errors[] = 'net_contribution does not equal the itemised components';
		}
		if ( $state['expedition_allocation'] + $state['operating_allocation'] !== $state['net_contribution'] ) {
			$errors[] = 'allocations do not sum to net_contribution';
		}
		if ( $state['expedition_allocation'] < 0 ) {
			$errors[] = 'expedition allocation is negative';
		}
		return $errors;
	}
}
