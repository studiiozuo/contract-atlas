<?php
/**
 * Engine settings (all configurable; stored as one option).
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Settings {

	public const OPTION = 'roh_engine_settings';

	public static function defaults(): array {
		return array_merge(
			Allocation_Calculator::defaults(),
			array(
				'currency'                 => 'USD',
				'settled_order_statuses'   => array( 'processing', 'completed' ),
				'fulfilled_order_statuses' => array( 'completed' ),
				'demo_mode'                => 'auto', // auto | on | off.
				'public_rate_limit'        => 120,    // Requests per minute per IP for public REST routes.
			)
		);
	}

	public static function all(): array {
		$saved = get_option( self::OPTION, array() );
		$all   = array_merge( self::defaults(), is_array( $saved ) ? $saved : array() );
		// Environment overrides for deployments.
		foreach ( array( 'allocation_bp' => 'ROH_ALLOCATION_BP', 'reserve_bp' => 'ROH_RESERVE_BP' ) as $key => $const ) {
			if ( defined( $const ) ) {
				$all[ $key ] = (int) constant( $const );
			}
		}
		return $all;
	}

	public static function get( string $key ) {
		$all = self::all();
		return $all[ $key ] ?? null;
	}

	public static function calculator_settings(): array {
		$all = self::all();
		// Per-expedition allocation overrides come from expedition records.
		$by = array();
		foreach ( Expeditions::all_raw() as $exp ) {
			if ( isset( $exp['allocation_bp'] ) && null !== $exp['allocation_bp'] ) {
				$by[ $exp['id'] ] = (int) $exp['allocation_bp'];
			}
		}
		$all['allocation_bp_by_exp'] = $by;
		return array_intersect_key( $all, Allocation_Calculator::defaults() );
	}

	/**
	 * Validate and save. Basis points are clamped to 0..10000; money to >= 0.
	 */
	public static function update( array $input ): array {
		$current = self::all();
		$bp      = array( 'allocation_bp', 'reserve_bp', 'fee_estimate_bp', 'fallback_cost_bp' );
		$money   = array( 'fee_estimate_fixed', 'fulfillment_per_order', 'fulfillment_per_item' );
		foreach ( $bp as $k ) {
			if ( isset( $input[ $k ] ) ) {
				$current[ $k ] = max( 0, min( 10000, (int) $input[ $k ] ) );
			}
		}
		foreach ( $money as $k ) {
			if ( isset( $input[ $k ] ) ) {
				$current[ $k ] = max( 0, (int) $input[ $k ] );
			}
		}
		if ( isset( $input['demo_mode'] ) && in_array( $input['demo_mode'], array( 'auto', 'on', 'off' ), true ) ) {
			$current['demo_mode'] = $input['demo_mode'];
		}
		unset( $current['allocation_bp_by_exp'] );
		$before = get_option( self::OPTION, array() );
		update_option( self::OPTION, $current, false );
		Audit::log( 'settings_updated', 'settings', 'engine', array( 'before' => $before, 'after' => $current ) );
		return $current;
	}
}
