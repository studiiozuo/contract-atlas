<?php
/**
 * Itemised expedition budgets: estimates, committed costs, actual spend.
 *
 * Committing or spending money is an owner decision: requires roh_approve_expenses and is audited.
 * This module records decisions; it never moves money.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Budgets {

	public const CATEGORIES = array( 'travel', 'production', 'local_support', 'sourcing', 'insurance', 'shipping', 'legal', 'contingency', 'other' );

	public static function for_expedition( string $exp_id ): array {
		global $wpdb;
		$table = Schema::table( 'expedition_budgets' );
		$rows  = (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE expedition_id = %s ORDER BY id ASC", $exp_id ), ARRAY_A ); // phpcs:ignore
		foreach ( $rows as &$r ) {
			foreach ( array( 'estimate_minor', 'committed_minor', 'spent_minor', 'id' ) as $k ) {
				$r[ $k ] = (int) $r[ $k ];
			}
		}
		return $rows;
	}

	public static function totals( string $exp_id ): array {
		$t = array( 'estimate' => 0, 'committed' => 0, 'spent' => 0 );
		foreach ( self::for_expedition( $exp_id ) as $r ) {
			if ( 'cancelled' === $r['status'] ) {
				continue;
			}
			$t['estimate']  += $r['estimate_minor'];
			$t['committed'] += $r['committed_minor'];
			$t['spent']     += $r['spent_minor'];
		}
		return $t;
	}

	public static function add_line( string $exp_id, string $category, string $label, int $estimate, string $estimate_status = 'placeholder', string $currency = 'USD' ): int {
		global $wpdb;
		$now = current_time( 'mysql', true );
		$wpdb->insert(
			Schema::table( 'expedition_budgets' ),
			array(
				'expedition_id'   => $exp_id,
				'category'        => in_array( $category, self::CATEGORIES, true ) ? $category : 'other',
				'label'           => substr( sanitize_text_field( $label ), 0, 191 ),
				'currency'        => $currency,
				'estimate_minor'  => max( 0, $estimate ),
				'estimate_status' => in_array( $estimate_status, array( 'placeholder', 'researched', 'quoted' ), true ) ? $estimate_status : 'placeholder',
				'status'          => 'estimate',
				'created_by'      => get_current_user_id(),
				'created_at'      => $now,
				'updated_at'      => $now,
			)
		);
		$id = (int) $wpdb->insert_id;
		Audit::log( 'budget_line_added', 'budget', (string) $id, array( 'expedition' => $exp_id, 'estimate' => $estimate ) );
		return $id;
	}

	/**
	 * Record an owner-approved commitment or actual spend against a line.
	 *
	 * @param string $kind 'commit' | 'spend' | 'cancel'.
	 * @return true|\WP_Error
	 */
	public static function record( int $line_id, string $kind, int $amount, string $approval_ref, string $note = '' ) {
		if ( ! current_user_can( 'roh_approve_expenses' ) ) {
			return new \WP_Error( 'roh_forbidden', 'Expense approval rights required.', array( 'status' => 403 ) );
		}
		if ( '' === trim( $approval_ref ) && 'cancel' !== $kind ) {
			return new \WP_Error( 'roh_approval_required', 'An approval reference (invoice, quote or approval id) is required.', array( 'status' => 422 ) );
		}
		if ( $amount < 0 ) {
			return new \WP_Error( 'roh_invalid', 'Amount must be positive.', array( 'status' => 422 ) );
		}
		global $wpdb;
		$table = Schema::table( 'expedition_budgets' );
		$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $line_id ), ARRAY_A ); // phpcs:ignore
		if ( ! $row ) {
			return new \WP_Error( 'roh_not_found', 'Budget line not found.', array( 'status' => 404 ) );
		}
		$update = array( 'updated_at' => current_time( 'mysql', true ), 'approval_ref' => substr( sanitize_text_field( $approval_ref ), 0, 64 ) );
		if ( 'commit' === $kind ) {
			$update['committed_minor'] = $amount;
			$update['status']          = 'committed';
		} elseif ( 'spend' === $kind ) {
			$update['spent_minor']     = (int) $row['spent_minor'] + $amount;
			$update['committed_minor'] = max( (int) $row['committed_minor'], $update['spent_minor'] );
			$update['status']          = 'spent';
		} elseif ( 'cancel' === $kind ) {
			$update['status'] = 'cancelled';
		} else {
			return new \WP_Error( 'roh_invalid', 'Unknown kind.', array( 'status' => 422 ) );
		}
		if ( '' !== $note ) {
			$update['note'] = sanitize_textarea_field( $note );
		}
		$wpdb->update( $table, $update, array( 'id' => $line_id ) );
		Audit::log( "budget_{$kind}", 'budget', (string) $line_id, array( 'amount' => $amount, 'approval_ref' => $approval_ref, 'before' => array( 'committed' => (int) $row['committed_minor'], 'spent' => (int) $row['spent_minor'] ) ) );
		return true;
	}
}
