<?php
/**
 * First-party campaign attribution: UTM source/medium/campaign, landing page and collection,
 * captured on landing and saved onto the WooCommerce order at checkout.
 *
 * Respects consent: capture is skipped unless the `roh_attribution_allowed` filter returns true
 * (default true only when no consent manager is configured; wire your CMP into this filter).
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Attribution {

	public const COOKIE = 'roh_attr';

	public static function init(): void {
		add_action( 'template_redirect', array( __CLASS__, 'capture' ) );
	}

	public static function capture(): void {
		if ( is_admin() || headers_sent() || ! apply_filters( 'roh_attribution_allowed', true ) ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- read-only marketing params.
		if ( empty( $_GET['utm_source'] ) && empty( $_GET['utm_campaign'] ) ) {
			return;
		}
		$data = array(
			'utm_source'   => isset( $_GET['utm_source'] ) ? substr( sanitize_text_field( wp_unslash( $_GET['utm_source'] ) ), 0, 100 ) : '',
			'utm_medium'   => isset( $_GET['utm_medium'] ) ? substr( sanitize_text_field( wp_unslash( $_GET['utm_medium'] ) ), 0, 100 ) : '',
			'utm_campaign' => isset( $_GET['utm_campaign'] ) ? substr( sanitize_text_field( wp_unslash( $_GET['utm_campaign'] ) ), 0, 100 ) : '',
			'landing_page' => esc_url_raw( home_url( wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '/', PHP_URL_PATH ) ) ),
			'collection'   => self::current_collection(),
			'ts'           => time(),
		);
		// phpcs:enable
		setcookie( self::COOKIE, wp_json_encode( $data ), array( 'expires' => time() + 30 * DAY_IN_SECONDS, 'path' => COOKIEPATH ?: '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax' ) );
	}

	private static function current_collection(): string {
		if ( is_singular( 'roh_expedition' ) ) {
			return (string) get_post_meta( get_queried_object_id(), '_roh_expedition_id', true );
		}
		if ( function_exists( 'is_product' ) && is_product() ) {
			return (string) get_post_meta( get_queried_object_id(), '_roh_expedition_id', true );
		}
		return '';
	}

	public static function save_to_order( $order ): void {
		if ( ! isset( $_COOKIE[ self::COOKIE ] ) || ! is_a( $order, 'WC_Order' ) ) {
			return;
		}
		$data = json_decode( wp_unslash( (string) $_COOKIE[ self::COOKIE ] ), true ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		if ( ! is_array( $data ) ) {
			return;
		}
		$clean = array();
		foreach ( array( 'utm_source', 'utm_medium', 'utm_campaign', 'collection' ) as $k ) {
			$clean[ $k ] = substr( sanitize_text_field( (string) ( $data[ $k ] ?? '' ) ), 0, 100 );
		}
		$clean['landing_page']     = esc_url_raw( (string) ( $data['landing_page'] ?? '' ) );
		$clean['conversion_event'] = 'checkout_order_created';
		$clean['product_ids']      = array_map( fn( $i ) => (int) $i->get_product_id(), array_values( $order->get_items( 'line_item' ) ) );
		$order->update_meta_data( '_roh_attribution', $clean );
		$order->save();
	}
}
