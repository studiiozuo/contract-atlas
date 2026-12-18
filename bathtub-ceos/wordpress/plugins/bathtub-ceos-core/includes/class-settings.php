<?php
/**
 * Founder-controlled switches. Each one is off by default, can only be
 * changed by a user with bc_approve, and every change is audited.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Settings {

	const OPTION = 'bc_core_settings';

	const DEFAULTS = array(
		'site_launched'    => false, // Public can see the storefront (otherwise: coming-soon page).
		'showcase_prerelease' => false, // Public can browse draft products, labelled Pre-release; nothing can be bought.
		'ordering_enabled' => false, // Approved products can be added to a real WooCommerce cart.
		'payments_enabled' => false, // Payment gateways are offered at checkout.
	);

	public static function all(): array {
		$v = get_option( self::OPTION, array() );
		return array_merge( self::DEFAULTS, is_array( $v ) ? array_intersect_key( $v, self::DEFAULTS ) : array() );
	}

	public static function get( string $key ): bool {
		return ! empty( self::all()[ $key ] );
	}

	/**
	 * Change a switch. Returns a WP_Error explaining why a change was refused.
	 *
	 * @return true|WP_Error
	 */
	public static function set( string $key, bool $value ) {
		if ( ! array_key_exists( $key, self::DEFAULTS ) ) {
			return new WP_Error( 'bc_unknown_setting', 'Unknown setting.' );
		}
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			BC_Audit_Log::record( 'settings.change_denied', 'settings', 0, array( 'key' => $key, 'value' => $value ) );
			return new WP_Error( 'bc_forbidden', __( 'Only the founder can change this.', 'bathtub-ceos-core' ) );
		}
		if ( $value ) {
			$missing = self::preconditions( $key );
			if ( $missing ) {
				BC_Audit_Log::record( 'settings.change_blocked', 'settings', 0, array( 'key' => $key, 'missing' => $missing ) );
				return new WP_Error( 'bc_preconditions', implode( ' ', $missing ) );
			}
		}
		$all         = self::all();
		$was         = ! empty( $all[ $key ] );
		$all[ $key ] = $value;
		if ( ! $value && 'ordering_enabled' === $key ) {
			$all['payments_enabled'] = false; // Payments never outlive ordering.
		}
		update_option( self::OPTION, $all, true );
		if ( $was !== $value ) {
			BC_Audit_Log::record( 'settings.' . $key . ( $value ? '.on' : '.off' ), 'settings', 0 );
		}
		return true;
	}

	/**
	 * What still has to be true before a switch can be turned on.
	 *
	 * @return string[] Human-readable missing requirements (empty = ready).
	 */
	public static function preconditions( string $key ): array {
		$missing = array();
		if ( 'ordering_enabled' === $key || 'payments_enabled' === $key ) {
			if ( ! self::get( 'site_launched' ) ) {
				$missing[] = __( 'Launch the site first.', 'bathtub-ceos-core' );
			}
			if ( ! BC_Approvals::live_product_ids() ) {
				$missing[] = __( 'Approve and publish at least one product.', 'bathtub-ceos-core' );
			}
			foreach ( self::required_policy_pages() as $label => $page_id ) {
				if ( ! $page_id || 'publish' !== get_post_status( $page_id ) ) {
					/* translators: %s: policy name */
					$missing[] = sprintf( __( 'Publish a %s page and set it in WooCommerce / Settings.', 'bathtub-ceos-core' ), $label );
				}
			}
		}
		if ( 'payments_enabled' === $key ) {
			if ( ! self::get( 'ordering_enabled' ) ) {
				$missing[] = __( 'Enable ordering first.', 'bathtub-ceos-core' );
			}
			if ( ! self::configured_gateways() ) {
				$missing[] = __( 'Configure and enable a payment gateway in WooCommerce (live credentials are entered there, never in this plugin).', 'bathtub-ceos-core' );
			}
		}
		return $missing;
	}

	/**
	 * @return array<string, int>
	 */
	public static function required_policy_pages(): array {
		return array(
			__( 'Terms', 'bathtub-ceos-core' )                    => (int) get_option( 'woocommerce_terms_page_id' ),
			__( 'Privacy policy', 'bathtub-ceos-core' )           => (int) get_option( 'wp_page_for_privacy_policy' ),
			__( 'Refund and returns policy', 'bathtub-ceos-core' ) => (int) get_option( 'woocommerce_refund_returns_page_id' ),
		);
	}

	/**
	 * Gateway IDs WooCommerce reports as enabled. (Checked against WooCommerce's
	 * own settings; the plugin never stores credentials or card data.)
	 *
	 * @return string[]
	 */
	public static function configured_gateways(): array {
		if ( ! function_exists( 'WC' ) || ! WC()->payment_gateways() ) {
			return array();
		}
		$ids = array();
		foreach ( WC()->payment_gateways()->payment_gateways() as $id => $gw ) {
			if ( 'yes' === $gw->enabled ) {
				$ids[] = (string) $id;
			}
		}
		return $ids;
	}
}
