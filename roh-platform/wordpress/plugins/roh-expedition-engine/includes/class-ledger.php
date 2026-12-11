<?php
/**
 * Append-only expedition funding ledger.
 *
 * Monetary columns are NEVER updated or deleted. Every order event recomputes each line's
 * target state (Allocation_Calculator) and appends only the difference from what is already
 * posted. Re-processing the same event therefore posts nothing (idempotent), and refunds,
 * chargebacks and cancellations become negative delta entries with a full history.
 *
 * Only settlement_status / reconciliation_status / settled_at may change, through audited
 * methods below.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Ledger {

	private const MAX_RETRIES = 3;

	public static function calculator(): Allocation_Calculator {
		return new Allocation_Calculator( Settings::calculator_settings() );
	}

	/**
	 * Sync one order snapshot into the ledger.
	 *
	 * @param array  $snapshot   Normalised snapshot (see Allocation_Calculator::calculate()).
	 * @param string $source     Short source label, e.g. "wc:status:processing" or "wc:refund:123".
	 * @return array<int,array> Entries appended (empty when nothing changed).
	 */
	public static function sync_order( array $snapshot, string $source = 'manual' ): array {
		$targets  = self::calculator()->calculate( $snapshot );
		$order_id = (int) $snapshot['order_id'];
		$appended = array();
		$had_any  = false;

		foreach ( $targets as $line_id => $target ) {
			for ( $attempt = 0; $attempt < self::MAX_RETRIES; $attempt++ ) {
				$posted = self::posted_line_state( $order_id, (int) $line_id );
				if ( $posted['entries'] > 0 ) {
					$had_any = true;
				}
				$delta    = array();
				$non_zero = false;
				foreach ( Allocation_Calculator::AMOUNT_FIELDS as $field ) {
					$delta[ $field ] = (int) $target[ $field ] - (int) $posted[ $field ];
					$non_zero        = $non_zero || 0 !== $delta[ $field ];
				}
				if ( ! $non_zero ) {
					break; // Already in sync: idempotent no-op.
				}
				$entry = self::build_entry( $snapshot, $target, $delta, $posted, $source );
				$ok    = self::insert( $entry );
				if ( $ok ) {
					$entry['ledger_entry_id'] = $ok;
					$appended[]               = $entry;
					do_action( 'roh_ledger_entry_recorded', $entry );
					break;
				}
				// Unique idempotency_key collision: a concurrent writer posted first. Recompute.
			}
		}

		if ( $appended ) {
			$exp_ids = array_values( array_unique( array_column( $appended, 'expedition_id' ) ) );
			Audit::log( 'ledger_sync', 'order', (string) $order_id, array( 'source' => $source, 'entries' => count( $appended ), 'expeditions' => $exp_ids ) );

			$all_zero = true;
			foreach ( $targets as $t ) {
				if ( 0 !== (int) $t['gross_revenue'] - (int) $t['discounts'] - (int) $t['refunds'] ) {
					$all_zero = false;
				}
			}
			if ( $all_zero && $had_any ) {
				do_action( 'roh_order_fully_reversed', $order_id, $exp_ids, (int) ( $snapshot['customer_id'] ?? 0 ) );
			}
			Milestones::recalculate( $exp_ids );
		}
		return $appended;
	}

	private static function build_entry( array $snapshot, array $target, array $delta, array $posted, string $source ): array {
		$order_id = (int) $snapshot['order_id'];
		$line_id  = (int) $target['line_id'];
		$seq      = (int) $posted['entries'] + 1;

		if ( 0 === (int) $posted['entries'] ) {
			$tx = 'sale';
		} elseif ( ! empty( $snapshot['chargeback'] ) ) {
			$tx = 'chargeback';
		} elseif ( 'paid' !== ( $snapshot['payment_state'] ?? '' ) ) {
			$tx = 'reversal';
		} elseif ( $delta['refunds'] > 0 ) {
			$tx = 'refund';
		} else {
			$tx = 'adjustment';
		}

		// Positive allocation is never available until settled. Negative deltas reduce settled
		// funds immediately if the line already has settled entries (conservative).
		if ( $delta['expedition_allocation'] > 0 || $delta['net_contribution'] > 0 ) {
			$settlement = 'pending';
		} else {
			$settlement = $posted['has_settled'] ? 'settled' : 'pending';
		}

		$customer_ref = (string) ( $snapshot['customer_ref'] ?? '' );

		return array_merge(
			$delta,
			array(
				'idempotency_key'       => hash( 'sha256', "order:{$order_id}|line:{$line_id}|seq:{$seq}" ),
				'order_id'              => $order_id,
				'order_line_id'         => $line_id,
				'expedition_id'         => (string) $target['expedition_id'],
				'product_id'            => (int) $target['product_id'],
				'sku'                   => substr( (string) $target['sku'], 0, 64 ),
				'quantity'              => 'sale' === $tx ? (int) $target['quantity'] : 0,
				'currency'              => strtoupper( substr( (string) ( $snapshot['currency'] ?? 'USD' ), 0, 3 ) ),
				'cost_is_estimate'      => ! empty( $target['cost_is_estimate'] ) ? 1 : 0,
				'transaction_status'    => $tx,
				'settlement_status'     => $settlement,
				'reconciliation_status' => 'unreconciled',
				'source_event'          => substr( $source, 0, 64 ),
				'customer_ref'          => substr( $customer_ref, 0, 64 ),
				'is_demo'               => ! empty( $snapshot['is_demo'] ) ? 1 : 0,
				'meta'                  => wp_json_encode(
					array(
						'customer_id' => (int) ( $snapshot['customer_id'] ?? 0 ),
						'seq'         => $seq,
					)
				),
				'created_at'            => current_time( 'mysql', true ),
				'settled_at'            => 'settled' === $settlement ? current_time( 'mysql', true ) : null,
			)
		);
	}

	/** @return int|false Inserted id or false on unique-key collision. */
	private static function insert( array $entry ) {
		global $wpdb;
		$suppress = $wpdb->suppress_errors( true );
		$ok       = $wpdb->insert( Schema::table( 'funding_ledger' ), $entry );
		$wpdb->suppress_errors( $suppress );
		return $ok ? (int) $wpdb->insert_id : false;
	}

	/**
	 * Cumulative posted state of one order line.
	 */
	public static function posted_line_state( int $order_id, int $line_id ): array {
		global $wpdb;
		$table = Schema::table( 'funding_ledger' );
		$sums  = implode( ', ', array_map( fn( $f ) => "COALESCE(SUM({$f}),0) AS {$f}", Allocation_Calculator::AMOUNT_FIELDS ) );
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT COUNT(*) AS entries, SUM(CASE WHEN settlement_status = 'settled' THEN 1 ELSE 0 END) AS settled_entries, {$sums} FROM {$table} WHERE order_id = %d AND order_line_id = %d", $order_id, $line_id ), ARRAY_A );
		$out = array(
			'entries'     => (int) ( $row['entries'] ?? 0 ),
			'has_settled' => (int) ( $row['settled_entries'] ?? 0 ) > 0,
		);
		foreach ( Allocation_Calculator::AMOUNT_FIELDS as $f ) {
			$out[ $f ] = (int) ( $row[ $f ] ?? 0 );
		}
		return $out;
	}

	/**
	 * Mark all pending entries of an order as settled (verified payout / settlement webhook / reconciliation).
	 */
	public static function mark_order_settled( int $order_id, string $source ): int {
		global $wpdb;
		$table   = Schema::table( 'funding_ledger' );
		$pending = (array) $wpdb->get_results( $wpdb->prepare( "SELECT ledger_entry_id, expedition_id, customer_ref, meta FROM {$table} WHERE order_id = %d AND settlement_status = 'pending'", $order_id ), ARRAY_A ); // phpcs:ignore
		if ( ! $pending ) {
			return 0;
		}
		$now     = current_time( 'mysql', true );
		$updated = (int) $wpdb->query( $wpdb->prepare( "UPDATE {$table} SET settlement_status = 'settled', settled_at = %s WHERE order_id = %d AND settlement_status = 'pending'", $now, $order_id ) ); // phpcs:ignore
		$exp_ids = array_values( array_unique( array_column( $pending, 'expedition_id' ) ) );
		$meta    = json_decode( (string) $pending[0]['meta'], true );
		Audit::log( 'ledger_settled', 'order', (string) $order_id, array( 'source' => $source, 'entries' => $updated ) );

		// Only announce a settled purchase if the order still has positive net sales.
		if ( self::order_net_sales( $order_id ) > 0 ) {
			do_action( 'roh_order_settled', $order_id, $exp_ids, (int) ( $meta['customer_id'] ?? 0 ), (string) $pending[0]['customer_ref'] );
		}
		Milestones::recalculate( $exp_ids );
		return $updated;
	}

	public static function order_net_sales( int $order_id ): int {
		global $wpdb;
		$table = Schema::table( 'funding_ledger' );
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COALESCE(SUM(gross_revenue - discounts - refunds),0) FROM {$table} WHERE order_id = %d", $order_id ) ); // phpcs:ignore
	}

	/**
	 * Settle orders whose pending entries are older than the configured maturity (if enabled).
	 */
	public static function settle_matured(): int {
		$days = (int) get_option( 'roh_settlement_delay_days', 0 );
		if ( $days <= 0 ) {
			return 0;
		}
		global $wpdb;
		$table  = Schema::table( 'funding_ledger' );
		$cutoff = gmdate( 'Y-m-d H:i:s', time() - $days * DAY_IN_SECONDS );
		$orders = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT order_id FROM {$table} WHERE settlement_status = 'pending' AND created_at <= %s", $cutoff ) ); // phpcs:ignore
		$count  = 0;
		foreach ( $orders as $oid ) {
			$count += self::mark_order_settled( (int) $oid, "maturity:{$days}d" );
		}
		return $count;
	}

	public static function set_reconciliation( array $entry_ids, string $status, string $note = '' ): int {
		if ( ! in_array( $status, array( 'unreconciled', 'reconciled', 'disputed' ), true ) ) {
			return 0;
		}
		$entry_ids = array_values( array_filter( array_map( 'absint', $entry_ids ) ) );
		if ( ! $entry_ids ) {
			return 0;
		}
		global $wpdb;
		$table        = Schema::table( 'funding_ledger' );
		$placeholders = implode( ',', array_fill( 0, count( $entry_ids ), '%d' ) );
		$n            = (int) $wpdb->query( $wpdb->prepare( "UPDATE {$table} SET reconciliation_status = %s WHERE ledger_entry_id IN ({$placeholders})", array_merge( array( $status ), $entry_ids ) ) ); // phpcs:ignore
		Audit::log( 'ledger_reconciliation', 'ledger', implode( ',', array_slice( $entry_ids, 0, 20 ) ), array( 'status' => $status, 'count' => $n, 'note' => $note ) );
		return $n;
	}

	public static function has_real_entries(): bool {
		global $wpdb;
		$table = Schema::table( 'funding_ledger' );
		return (bool) $wpdb->get_var( "SELECT 1 FROM {$table} WHERE is_demo = 0 LIMIT 1" ); // phpcs:ignore
	}

	/**
	 * Aggregate totals per expedition. Demo entries are used only when no real entries exist.
	 *
	 * @return array<string,array<string,int>> keyed by expedition_id.
	 */
	public static function totals( ?string $expedition_id = null ): array {
		global $wpdb;
		$table = Schema::table( 'funding_ledger' );
		$demo  = self::has_real_entries() ? 0 : 1;
		$where = $wpdb->prepare( 'is_demo = %d', $demo );
		if ( null !== $expedition_id ) {
			$where .= $wpdb->prepare( ' AND expedition_id = %s', $expedition_id );
		}
		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$rows = (array) $wpdb->get_results(
			"SELECT expedition_id,
				COALESCE(SUM(gross_revenue),0) AS gross_revenue,
				COALESCE(SUM(discounts),0) AS discounts,
				COALESCE(SUM(refunds),0) AS refunds,
				COALESCE(SUM(production_cost),0) AS production_cost,
				COALESCE(SUM(processing_fee),0) AS processing_fee,
				COALESCE(SUM(fulfillment_cost),0) AS fulfillment_cost,
				COALESCE(SUM(reserve_amount),0) AS reserve_amount,
				COALESCE(SUM(net_contribution),0) AS net_contribution,
				COALESCE(SUM(expedition_allocation),0) AS allocated_total,
				COALESCE(SUM(CASE WHEN settlement_status = 'settled' THEN expedition_allocation ELSE 0 END),0) AS allocated_settled,
				COALESCE(SUM(CASE WHEN settlement_status = 'settled' THEN gross_revenue - discounts - refunds ELSE 0 END),0) AS net_sales_settled,
				COALESCE(SUM(operating_allocation),0) AS operating_allocation
			FROM {$table} WHERE {$where} GROUP BY expedition_id",
			ARRAY_A
		);
		// Portable across MySQL/MariaDB/SQLite: aggregate per customer, count positives in PHP.
		$per_customer = (array) $wpdb->get_results(
			"SELECT expedition_id, customer_ref, SUM(gross_revenue - discounts - refunds) AS net_sales
			FROM {$table} WHERE {$where} AND customer_ref <> '' AND settlement_status = 'settled'
			GROUP BY expedition_id, customer_ref",
			ARRAY_A
		);
		// phpcs:enable
		$sup = array();
		foreach ( $per_customer as $pc ) {
			if ( (int) $pc['net_sales'] > 0 ) {
				$sup[ $pc['expedition_id'] ] = ( $sup[ $pc['expedition_id'] ] ?? 0 ) + 1;
			}
		}
		$out = array();
		foreach ( $rows as $r ) {
			$id = (string) $r['expedition_id'];
			unset( $r['expedition_id'] );
			$out[ $id ]                        = array_map( 'intval', $r );
			$out[ $id ]['allocated_pending']   = $out[ $id ]['allocated_total'] - $out[ $id ]['allocated_settled'];
			$out[ $id ]['supporters_verified'] = (int) ( $sup[ $id ] ?? 0 );
			$out[ $id ]['is_demo']             = (bool) $demo;
		}
		return $out;
	}

	public static function distinct_supporters(): int {
		global $wpdb;
		$table = Schema::table( 'funding_ledger' );
		$demo  = self::has_real_entries() ? 0 : 1;
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$sums = $wpdb->get_col( $wpdb->prepare( "SELECT SUM(gross_revenue - discounts - refunds) FROM {$table} WHERE is_demo = %d AND customer_ref <> '' AND settlement_status = 'settled' GROUP BY customer_ref", $demo ) );
		return count( array_filter( $sums, fn( $v ) => (int) $v > 0 ) );
	}

	/**
	 * Paginated private ledger query.
	 */
	public static function query( array $args = array() ): array {
		global $wpdb;
		$table  = Schema::table( 'funding_ledger' );
		$where  = array( '1=1' );
		$params = array();
		foreach ( array( 'expedition_id', 'transaction_status', 'settlement_status', 'reconciliation_status' ) as $f ) {
			if ( ! empty( $args[ $f ] ) ) {
				$where[]  = "{$f} = %s";
				$params[] = (string) $args[ $f ];
			}
		}
		if ( ! empty( $args['order_id'] ) ) {
			$where[]  = 'order_id = %d';
			$params[] = (int) $args['order_id'];
		}
		$per_page = max( 1, min( 500, (int) ( $args['per_page'] ?? 50 ) ) );
		$page     = max( 1, (int) ( $args['page'] ?? 1 ) );
		$w        = implode( ' AND ', $where );
		$total    = (int) $wpdb->get_var( $params ? $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE {$w}", $params ) : "SELECT COUNT(*) FROM {$table} WHERE {$w}" ); // phpcs:ignore
		$params[] = $per_page;
		$params[] = ( $page - 1 ) * $per_page;
		$rows     = (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE {$w} ORDER BY ledger_entry_id DESC LIMIT %d OFFSET %d", $params ), ARRAY_A ); // phpcs:ignore
		foreach ( $rows as &$r ) {
			foreach ( Allocation_Calculator::AMOUNT_FIELDS as $f ) {
				$r[ $f ] = (int) $r[ $f ];
			}
		}
		return array( 'total' => $total, 'page' => $page, 'per_page' => $per_page, 'rows' => $rows );
	}

	public const EXPORT_COLUMNS = array(
		'ledger_entry_id', 'order_id', 'order_line_id', 'expedition_id', 'sku', 'quantity', 'currency',
		'gross_revenue', 'discounts', 'refunds', 'production_cost', 'processing_fee', 'fulfillment_cost',
		'reserve_amount', 'net_contribution', 'expedition_allocation', 'operating_allocation', 'cost_is_estimate',
		'transaction_status', 'settlement_status', 'reconciliation_status', 'source_event', 'is_demo', 'created_at', 'settled_at',
	);

	/**
	 * CSV export (amounts in minor units). Excludes customer_ref and meta (no customer data).
	 */
	public static function export_csv( array $args = array() ): string {
		$fh = fopen( 'php://temp', 'w+' );
		fputcsv( $fh, self::EXPORT_COLUMNS );
		$page = 1;
		do {
			$res = self::query( array_merge( $args, array( 'per_page' => 500, 'page' => $page ) ) );
			foreach ( $res['rows'] as $r ) {
				$line = array();
				foreach ( self::EXPORT_COLUMNS as $c ) {
					$v = (string) ( $r[ $c ] ?? '' );
					// Neutralise spreadsheet formula injection.
					$line[] = preg_match( '/^[=+\-@]/', $v ) && ! is_numeric( $v ) ? "'" . $v : $v;
				}
				fputcsv( $fh, $line );
			}
			++$page;
		} while ( count( $res['rows'] ) === 500 );
		rewind( $fh );
		$csv = stream_get_contents( $fh );
		fclose( $fh );
		Audit::log( 'ledger_exported', 'ledger', '', array( 'filters' => $args ) );
		return (string) $csv;
	}
}
