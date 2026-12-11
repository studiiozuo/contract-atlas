<?php
/**
 * Expedition milestone engine.
 *
 * LOCKED <-> ELIGIBLE transitions are automatic and based ONLY on settled (verified) expedition
 * allocation. Every other transition is a human decision gated by capability. Nothing is ever
 * booked or spent automatically when a threshold is reached.
 *
 * Status history lives in the append-only roh_milestone_events table; the current status is the
 * latest event.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Milestones {

	public const STATUSES = array( 'locked', 'eligible', 'approved', 'in_progress', 'completed', 'delayed', 'paused' );

	public const LABELS = array(
		'locked'      => 'LOCKED',
		'eligible'    => 'ELIGIBLE',
		'approved'    => 'APPROVED',
		'in_progress' => 'IN PROGRESS',
		'completed'   => 'COMPLETED',
		'delayed'     => 'DELAYED',
		'paused'      => 'PAUSED',
	);

	/** Manual transitions allowed (from => [to...]). */
	public const MANUAL = array(
		'eligible'    => array( 'approved', 'paused' ),
		'approved'    => array( 'in_progress', 'delayed', 'paused' ),
		'in_progress' => array( 'completed', 'delayed', 'paused' ),
		'delayed'     => array( 'in_progress', 'paused' ),
		'paused'      => array( 'approved', 'in_progress' ),
	);

	/**
	 * Milestone definitions for an expedition (from expedition record, else default template).
	 */
	public static function definitions( string $expedition_id ): array {
		$exp  = Expeditions::get_raw( $expedition_id );
		$defs = $exp['milestones'] ?? null;
		if ( empty( $defs ) ) {
			$defs = Seeder::milestone_template();
		}
		usort( $defs, fn( $a, $b ) => (int) $a['threshold'] <=> (int) $b['threshold'] );
		return $defs;
	}

	public static function current_statuses( string $expedition_id ): array {
		global $wpdb;
		$table = Schema::table( 'milestone_events' );
		$rows  = (array) $wpdb->get_results( $wpdb->prepare( "SELECT milestone_key, to_status, created_at, reason FROM {$table} WHERE expedition_id = %s ORDER BY id ASC", $expedition_id ), ARRAY_A ); // phpcs:ignore
		$out   = array();
		foreach ( $rows as $r ) {
			$out[ $r['milestone_key'] ] = $r;
		}
		return $out;
	}

	/**
	 * Public list with status for an expedition.
	 */
	public static function for_expedition( string $expedition_id ): array {
		$settled  = (int) ( Ledger::totals( $expedition_id )[ $expedition_id ]['allocated_settled'] ?? 0 );
		$statuses = self::current_statuses( $expedition_id );
		$out      = array();
		foreach ( self::definitions( $expedition_id ) as $def ) {
			$key    = (string) $def['key'];
			$status = $statuses[ $key ]['to_status'] ?? 'locked';
			$out[]  = array(
				'key'          => $key,
				'label'        => (string) $def['label'],
				'unlocks'      => (string) ( $def['unlocks'] ?? '' ),
				'threshold'    => (int) $def['threshold'],
				'status'       => $status,
				'status_label' => self::LABELS[ $status ] ?? strtoupper( $status ),
				'remaining'    => max( 0, (int) $def['threshold'] - $settled ),
				'updated_at'   => $statuses[ $key ]['created_at'] ?? null,
				'update_note'  => in_array( $status, array( 'completed', 'delayed', 'paused', 'in_progress' ), true ) ? (string) ( $statuses[ $key ]['reason'] ?? '' ) : '',
			);
		}
		return $out;
	}

	/**
	 * Automatic, verified-funding-based transitions only.
	 *
	 * @param string[] $expedition_ids
	 */
	public static function recalculate( array $expedition_ids = array() ): array {
		if ( ! $expedition_ids ) {
			$expedition_ids = array_column( Expeditions::all_raw(), 'id' );
		}
		$changes = array();
		foreach ( $expedition_ids as $exp_id ) {
			$exp_id   = (string) $exp_id;
			$settled  = (int) ( Ledger::totals( $exp_id )[ $exp_id ]['allocated_settled'] ?? 0 );
			$statuses = self::current_statuses( $exp_id );
			foreach ( self::definitions( $exp_id ) as $def ) {
				$key     = (string) $def['key'];
				$current = $statuses[ $key ]['to_status'] ?? 'locked';
				$reached = $settled >= (int) $def['threshold'];
				if ( 'locked' === $current && $reached ) {
					self::record( $exp_id, $key, 'locked', 'eligible', 'Settled expedition allocation reached threshold.', $settled, 0 );
					$changes[] = array( $exp_id, $key, 'eligible' );
				} elseif ( 'eligible' === $current && ! $reached ) {
					self::record( $exp_id, $key, 'eligible', 'locked', 'Settled allocation fell below threshold (refund or chargeback).', $settled, 0 );
					$changes[] = array( $exp_id, $key, 'locked' );
				} elseif ( ! $reached && in_array( $current, array( 'approved', 'in_progress' ), true ) ) {
					// Never auto-revert human decisions; raise an alert for the Treasurer/owner instead.
					do_action( 'roh_milestone_funding_shortfall', $exp_id, $key, $settled, (int) $def['threshold'] );
				}
			}
		}
		return $changes;
	}

	/**
	 * Human-initiated transition. Capability enforced here (server-side), not just in the UI.
	 *
	 * @return true|\WP_Error
	 */
	public static function transition( string $expedition_id, string $key, string $to, string $note = '' ) {
		if ( ! current_user_can( 'roh_manage_expeditions' ) ) {
			return new \WP_Error( 'roh_forbidden', 'You cannot change milestone status.', array( 'status' => 403 ) );
		}
		if ( 'approved' === $to && ! current_user_can( 'roh_approve_expenses' ) ) {
			return new \WP_Error( 'roh_forbidden', 'Approving a milestone requires expense approval rights.', array( 'status' => 403 ) );
		}
		$defs = array_column( self::definitions( $expedition_id ), null, 'key' );
		if ( ! isset( $defs[ $key ] ) ) {
			return new \WP_Error( 'roh_not_found', 'Unknown milestone.', array( 'status' => 404 ) );
		}
		$statuses = self::current_statuses( $expedition_id );
		$from     = $statuses[ $key ]['to_status'] ?? 'locked';
		if ( ! in_array( $to, self::MANUAL[ $from ] ?? array(), true ) ) {
			return new \WP_Error( 'roh_invalid_transition', sprintf( 'Cannot move from %s to %s.', $from, $to ), array( 'status' => 409 ) );
		}
		$note = trim( wp_strip_all_tags( $note ) );
		if ( in_array( $to, array( 'completed', 'delayed', 'paused' ), true ) && strlen( $note ) < 10 ) {
			return new \WP_Error( 'roh_note_required', 'A public operational update (10+ characters) is required for this status.', array( 'status' => 422 ) );
		}
		$settled = (int) ( Ledger::totals( $expedition_id )[ $expedition_id ]['allocated_settled'] ?? 0 );
		self::record( $expedition_id, $key, $from, $to, $note, $settled, get_current_user_id() );
		return true;
	}

	private static function record( string $exp_id, string $key, string $from, string $to, string $reason, int $settled, int $actor ): void {
		global $wpdb;
		$wpdb->insert(
			Schema::table( 'milestone_events' ),
			array(
				'expedition_id'     => $exp_id,
				'milestone_key'     => $key,
				'from_status'       => $from,
				'to_status'         => $to,
				'reason'            => $reason,
				'allocated_settled' => $settled,
				'actor_user_id'     => $actor,
				'created_at'        => current_time( 'mysql', true ),
			),
			array( '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s' )
		);
		Audit::log( 'milestone_transition', 'milestone', "{$exp_id}:{$key}", array( 'from' => $from, 'to' => $to, 'settled' => $settled ) );
		do_action( 'roh_milestone_status_changed', $exp_id, $key, $from, $to, array( 'reason' => $reason, 'allocated_settled' => $settled, 'actor' => $actor ) );
	}

	public static function count_with_status( array $statuses ): int {
		$n = 0;
		foreach ( Expeditions::all_raw() as $exp ) {
			foreach ( self::current_statuses( $exp['id'] ) as $row ) {
				if ( in_array( $row['to_status'], $statuses, true ) ) {
					++$n;
				}
			}
		}
		return $n;
	}
}
