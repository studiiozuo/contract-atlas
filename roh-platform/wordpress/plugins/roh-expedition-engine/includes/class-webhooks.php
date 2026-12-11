<?php
/**
 * Signed settlement webhooks.
 *
 * POST /wp-json/roh/v1/webhooks/settlement
 * Header  ROH-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" using ROH_WEBHOOK_SECRET>
 * Body    {"event_id":"evt_123","type":"order.settled"|"order.chargeback"|"order.chargeback_won","order_id":123,"chargeback_fee":1500}
 *
 * Intended senders: a payout-reconciliation job, or a relay that verifies the payment provider's
 * own signature first (e.g. Stripe "payout.paid" / "charge.dispute.*") and forwards a minimal event.
 * Duplicate deliveries are detected by (source, event_id) and acknowledged without reprocessing.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Webhooks {

	public const TOLERANCE = 300;

	public static function secret(): string {
		if ( defined( 'ROH_WEBHOOK_SECRET' ) && '' !== (string) ROH_WEBHOOK_SECRET ) {
			return (string) ROH_WEBHOOK_SECRET;
		}
		return (string) get_option( 'roh_webhook_secret', '' );
	}

	/**
	 * Pure signature check (constant-time).
	 */
	public static function verify( string $payload, string $header, string $secret, ?int $now = null ): bool {
		if ( '' === $secret || '' === $header ) {
			return false;
		}
		$t    = null;
		$sigs = array();
		foreach ( explode( ',', $header ) as $part ) {
			$kv = explode( '=', trim( $part ), 2 );
			if ( 2 !== count( $kv ) ) {
				continue;
			}
			if ( 't' === $kv[0] && ctype_digit( $kv[1] ) ) {
				$t = (int) $kv[1];
			} elseif ( 'v1' === $kv[0] ) {
				$sigs[] = strtolower( $kv[1] );
			}
		}
		$now = $now ?? time();
		if ( null === $t || abs( $now - $t ) > self::TOLERANCE || ! $sigs ) {
			return false;
		}
		$expected = hash_hmac( 'sha256', $t . '.' . $payload, $secret );
		foreach ( $sigs as $sig ) {
			if ( hash_equals( $expected, $sig ) ) {
				return true;
			}
		}
		return false;
	}

	public static function sign( string $payload, string $secret, ?int $t = null ): string {
		$t = $t ?? time();
		return 't=' . $t . ',v1=' . hash_hmac( 'sha256', $t . '.' . $payload, $secret );
	}

	public static function handle( \WP_REST_Request $request ) {
		$body = (string) $request->get_body();
		if ( ! self::verify( $body, (string) $request->get_header( 'roh_signature' ), self::secret() ) ) {
			Audit::log( 'webhook_rejected', 'webhook', '', array( 'reason' => 'bad_signature' ) );
			return new \WP_Error( 'roh_bad_signature', 'Invalid signature.', array( 'status' => 401 ) );
		}
		$data = json_decode( $body, true );
		if ( ! is_array( $data ) || empty( $data['event_id'] ) || empty( $data['type'] ) || empty( $data['order_id'] ) ) {
			return new \WP_Error( 'roh_bad_payload', 'Malformed event.', array( 'status' => 400 ) );
		}
		$event_id = substr( preg_replace( '/[^A-Za-z0-9_\-.:]/', '', (string) $data['event_id'] ), 0, 128 );
		$type     = (string) $data['type'];
		$order_id = absint( $data['order_id'] );

		global $wpdb;
		$suppress = $wpdb->suppress_errors( true );
		$inserted = $wpdb->insert(
			Schema::table( 'webhook_events' ),
			array(
				'event_id'     => $event_id,
				'source'       => 'settlement',
				'event_type'   => substr( $type, 0, 64 ),
				'payload_hash' => hash( 'sha256', $body ),
				'status'       => 'received',
				'received_at'  => current_time( 'mysql', true ),
			)
		);
		$wpdb->suppress_errors( $suppress );
		if ( ! $inserted ) {
			return rest_ensure_response( array( 'ok' => true, 'duplicate' => true ) );
		}

		$result = array( 'ok' => true, 'duplicate' => false );
		switch ( $type ) {
			case 'order.settled':
				$result['settled_entries'] = Ledger::mark_order_settled( $order_id, "webhook:{$event_id}" );
				break;
			case 'order.chargeback':
			case 'order.chargeback_won':
				if ( function_exists( 'wc_get_order' ) && ( $order = wc_get_order( $order_id ) ) ) {
					$order->update_meta_data( '_roh_chargeback', 'order.chargeback' === $type ? 1 : 0 );
					if ( isset( $data['chargeback_fee'] ) ) {
						$order->update_meta_data( '_roh_chargeback_fee', absint( $data['chargeback_fee'] ) );
					}
					$order->save();
					$result['entries'] = count( WooCommerce_Adapter::sync( $order_id, "webhook:{$event_id}" ) );
				} else {
					$result['ok']   = false;
					$result['note'] = 'WooCommerce not active; chargeback not applied.';
				}
				break;
			default:
				$result['ok']   = false;
				$result['note'] = 'Unknown event type ignored.';
		}
		$wpdb->update( Schema::table( 'webhook_events' ), array( 'status' => $result['ok'] ? 'processed' : 'ignored', 'processed_at' => current_time( 'mysql', true ) ), array( 'source' => 'settlement', 'event_id' => $event_id ) );
		Audit::log( 'webhook_processed', 'webhook', $event_id, array( 'type' => $type, 'order_id' => $order_id, 'result' => $result ) );
		return rest_ensure_response( $result );
	}
}
