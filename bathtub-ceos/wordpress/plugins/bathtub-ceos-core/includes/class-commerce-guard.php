<?php
/**
 * Commerce guards: pre-launch holding page, draft visibility for preview
 * viewers, purchasability, payment gateways and availability wording.
 *
 * Nothing here processes payments or stores card data. Payment gateways are
 * configured in WooCommerce itself; this class only decides whether they are
 * offered, and that switch stays off until the founder turns it on.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Commerce_Guard {

	public static function init(): void {
		add_action( 'template_redirect', array( __CLASS__, 'coming_soon' ), 1 );
		add_action( 'pre_get_posts', array( __CLASS__, 'show_drafts_to_previewers' ) );
		add_filter( 'woocommerce_is_purchasable', array( __CLASS__, 'purchasable' ), 99, 2 );
		add_filter( 'woocommerce_variation_is_purchasable', array( __CLASS__, 'purchasable' ), 99, 2 );
		add_filter( 'woocommerce_available_payment_gateways', array( __CLASS__, 'gateways' ), 99 );
		add_filter( 'woocommerce_get_availability_text', array( __CLASS__, 'availability_text' ), 99, 2 );
	}

	/**
	 * Until launch, everyone without preview access sees the holding page.
	 */
	public static function coming_soon(): void {
		if ( BC_Settings::get( 'site_launched' ) || bc_core_viewer_can_preview() || is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return;
		}
		if ( is_page( array( (int) get_option( 'wp_page_for_privacy_policy' ) ) ) && get_option( 'wp_page_for_privacy_policy' ) ) {
			return; // Policies stay readable.
		}
		nocache_headers();
		status_header( 200 );
		$tpl = locate_template( 'coming-soon.php' );
		if ( $tpl ) {
			include $tpl;
		} else {
			echo '<!doctype html><meta name="robots" content="noindex"><title>' . esc_html( get_bloginfo( 'name' ) ) . '</title><p style="font:20px system-ui;text-align:center;margin-top:20vh">' . esc_html__( 'Coming soon.', 'bathtub-ceos-core' ) . '</p>';
		}
		exit;
	}

	public static function show_drafts_to_previewers( WP_Query $q ): void {
		if ( is_admin() || ! $q->is_main_query() || ! bc_core_viewer_can_see_drafts() ) {
			return;
		}
		$type = $q->get( 'post_type' );
		if ( 'product' === $type || ( is_array( $type ) && in_array( 'product', $type, true ) ) || $q->get( 'product' ) ) {
			$q->set( 'post_status', array( 'publish', 'draft', 'pending' ) );
		}
	}

	/**
	 * Purchasable only when ordering is on, the product is live and its
	 * supplier availability has been confirmed by the founder.
	 */
	public static function purchasable( bool $ok, $product ): bool {
		return $ok && self::orderable( $product );
	}

	public static function orderable( $product ): bool {
		if ( ! $product instanceof WC_Product || ! BC_Settings::get( 'ordering_enabled' ) ) {
			return false;
		}
		$parent = $product->get_parent_id() ? wc_get_product( $product->get_parent_id() ) : $product;
		// The Season pass and episode chip-ins are digital: no supplier to confirm. Everything else needs a validated supplier.
		$digital = (bool) $parent && ( $parent->get_meta( '_bc_season_pass' ) || $parent->get_meta( '_bc_episode_chip' ) ) && $parent->is_virtual();
		return $parent && 'publish' === $parent->get_status() && ( $digital || 'validated' === $parent->get_meta( '_bc_supplier_status' ) );
	}

	public static function gateways( $gateways ) {
		if ( is_admin() && ! wp_doing_ajax() ) {
			return $gateways;
		}
		return BC_Settings::get( 'payments_enabled' ) ? $gateways : array();
	}

	public static function availability_text( $text, $product ) {
		if ( $product instanceof WC_Product && ! self::orderable( $product ) ) {
			return __( 'Pre-release — not available to order yet', 'bathtub-ceos-core' );
		}
		return $text;
	}
}
