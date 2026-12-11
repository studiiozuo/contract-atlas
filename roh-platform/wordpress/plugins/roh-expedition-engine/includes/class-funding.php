<?php
/**
 * Public-safe funding summaries and platform statistics.
 *
 * Progress is computed from SETTLED allocation only. Pending allocation is reported separately
 * and must be labelled "pending settlement — not yet available" wherever it is shown.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Funding {

	public static function is_demo(): bool {
		$mode = Settings::get( 'demo_mode' );
		if ( 'on' === $mode ) {
			return true;
		}
		if ( 'off' === $mode ) {
			return false;
		}
		return ! Ledger::has_real_entries();
	}

	public static function summary( string $exp_id ): array {
		$exp      = Expeditions::get_raw( $exp_id );
		$currency = (string) ( $exp['currency'] ?? Settings::get( 'currency' ) );
		$t        = Ledger::totals( $exp_id )[ $exp_id ] ?? array();
		$b        = Budgets::totals( $exp_id );
		$settled  = (int) ( $t['allocated_settled'] ?? 0 );
		$target   = (int) ( $exp['budget_target'] ?? 0 );

		$next = null;
		foreach ( Milestones::definitions( $exp_id ) as $def ) {
			if ( $settled < (int) $def['threshold'] ) {
				$next = array(
					'key'       => (string) $def['key'],
					'label'     => (string) $def['label'],
					'threshold' => (int) $def['threshold'],
					'remaining' => (int) $def['threshold'] - $settled,
				);
				break;
			}
		}

		$outstanding_commitments = max( 0, $b['committed'] - $b['spent'] );
		return array(
			'expedition_id'           => $exp_id,
			'currency'                => $currency,
			'gross_merchandise_sales' => (int) ( $t['gross_revenue'] ?? 0 ) - (int) ( $t['discounts'] ?? 0 ) - (int) ( $t['refunds'] ?? 0 ),
			'net_contribution'        => (int) ( $t['net_contribution'] ?? 0 ),
			'allocated_total'         => (int) ( $t['allocated_total'] ?? 0 ),
			'allocated_settled'       => $settled,
			'allocated_pending'       => (int) ( $t['allocated_pending'] ?? 0 ),
			'committed_costs'         => $b['committed'],
			'spent_costs'             => $b['spent'],
			'available_cash'          => max( 0, $settled - $b['spent'] - $outstanding_commitments ),
			'budget_target'           => $target,
			'progress_pct'            => $target > 0 ? min( 100, (int) floor( max( 0, $settled ) * 100 / $target ) ) : 0,
			'supporters_verified'     => (int) ( $t['supporters_verified'] ?? 0 ),
			'next_milestone'          => $next,
			'is_demo'                 => self::is_demo(),
		);
	}

	public static function platform_stats(): array {
		$all       = Expeditions::all_raw();
		$totals    = Ledger::totals();
		$revenue   = 0;
		$allocated = 0;
		foreach ( $totals as $t ) {
			$revenue   += (int) $t['net_sales_settled'];
			$allocated += (int) $t['allocated_settled'];
		}
		$artisans = get_posts(
			array(
				'post_type'   => 'roh_artisan',
				'post_status' => 'publish',
				'meta_key'    => '_roh_partnership_status', // phpcs:ignore WordPress.DB.SlowDBQuery
				'meta_value'  => 'verified', // phpcs:ignore WordPress.DB.SlowDBQuery
				'numberposts' => -1,
				'fields'      => 'ids',
			)
		);
		return array(
			'active_expeditions'              => count( array_filter( $all, fn( $e ) => in_array( $e['status'], array( 'active', 'production' ), true ) ) ),
			'completed_expeditions'           => count( array_filter( $all, fn( $e ) => 'completed' === $e['status'] ) ),
			'merchandise_revenue'             => $revenue,
			'expedition_funds_allocated'      => $allocated,
			'verified_supporters'             => Ledger::distinct_supporters(),
			'documentary_milestones_achieved' => Milestones::count_with_status( array( 'completed' ) ),
			'confirmed_artisan_partnerships'  => count( $artisans ),
			'currency'                        => (string) Settings::get( 'currency' ),
			'is_demo'                         => self::is_demo(),
			'as_of'                           => gmdate( 'c' ),
		);
	}

	/**
	 * Private owner dashboard figures (requires roh_manage_finances at the REST layer).
	 */
	public static function owner_dashboard(): array {
		$per = array();
		$sum = array_fill_keys( array( 'gross_merchandise_sales', 'net_contribution', 'allocated_total', 'allocated_settled', 'allocated_pending', 'committed_costs', 'spent_costs', 'available_cash' ), 0 );
		$op  = 0;
		foreach ( Expeditions::all_raw() as $e ) {
			$s                 = self::summary( (string) $e['id'] );
			$s['title']        = $e['title'];
			$s['status']       = $e['status'];
			$s['risk_level']   = $e['risk_level'] ?? 'standard';
			$s['milestones']   = Milestones::for_expedition( (string) $e['id'] );
			$s['budget_lines'] = Budgets::for_expedition( (string) $e['id'] );
			$per[]             = $s;
			foreach ( $sum as $k => $v ) {
				$sum[ $k ] += (int) $s[ $k ];
			}
		}
		foreach ( Ledger::totals() as $t ) {
			$op += (int) $t['operating_allocation'];
		}
		$sum['operating_contribution'] = $op;
		return array(
			'totals'      => $sum,
			'expeditions' => $per,
			'is_demo'     => self::is_demo(),
			'settings'    => array_intersect_key( Settings::all(), Allocation_Calculator::defaults() ),
		);
	}
}
