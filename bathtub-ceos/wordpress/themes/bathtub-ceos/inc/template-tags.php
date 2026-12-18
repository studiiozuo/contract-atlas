<?php
/**
 * Template helpers used by the generated parts.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;

/**
 * URL for one of the storefront's fixed destinations.
 *
 * @param string $key      home|shop|tools.
 * @param string $fragment Optional "#anchor".
 */
/**
 * URL of a published policy/help page, or '' while it is still a draft
 * (the footer then opens the short in-page summary instead).
 */
function bc_policy_url( string $key ): string {
	$opts  = array( 'privacy' => 'wp_page_for_privacy_policy', 'terms' => 'woocommerce_terms_page_id', 'returns' => 'woocommerce_refund_returns_page_id' );
	$slugs = array( 'size' => 'size-guide', 'shipping' => 'shipping-policy', 'returns' => 'refund_returns', 'tracking' => 'order-tracking', 'privacy' => 'privacy-policy', 'terms' => 'terms-and-conditions' );
	$id    = isset( $opts[ $key ] ) ? (int) get_option( $opts[ $key ] ) : 0;
	if ( ! $id && isset( $slugs[ $key ] ) ) {
		$page = get_page_by_path( $slugs[ $key ] );
		$id   = $page ? (int) $page->ID : 0;
	}
	return $id && 'publish' === get_post_status( $id ) ? (string) get_permalink( $id ) : '';
}

function bc_url( string $key, string $fragment = '' ): string {
	switch ( $key ) {
		case 'shop':
			$url = function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/shop/' );
			break;
		case 'tools':
		case 'about':
			$page = get_page_by_path( $key );
			$url  = $page ? get_permalink( $page ) : home_url( '/' . $key . '/' );
			break;
		default:
			$url = home_url( '/' );
	}
	return $url . $fragment;
}

/**
 * The data-page value the front-end scripts key off.
 */
function bc_page_id(): string {
	if ( is_front_page() ) {
		return 'home';
	}
	if ( function_exists( 'is_product' ) && is_product() ) {
		return 'product';
	}
	if ( function_exists( 'is_shop' ) && ( is_shop() || is_product_taxonomy() ) ) {
		return 'shop';
	}
	if ( is_page( 'tools' ) ) {
		return 'tools';
	}
	return 'page';
}

/**
 * Whether the current viewer is looking at unpublished (draft) content:
 * the founder, or someone holding a valid preview link. Provided by the
 * core plugin; without it nothing is ever treated as previewable.
 */
function bc_viewer_in_preview(): bool {
	return function_exists( 'bc_core_viewer_can_preview' ) && bc_core_viewer_can_preview();
}

/**
 * Slim bar that tells preview viewers exactly what they are seeing.
 */
function bc_status_bar(): void {
	if ( ! bc_viewer_in_preview() ) {
		return;
	}
	$launched = function_exists( 'bc_core_site_launched' ) && bc_core_site_launched();
	$exit     = function_exists( 'bc_core_preview_exit_url' ) ? bc_core_preview_exit_url() : '';
	echo '<div class="bc-statusbar" role="status"><span class="bc-statusbar-dot" aria-hidden="true"></span>';
	echo esc_html(
		$launched
			? __( 'Preview mode · draft products are visible to you only', 'bathtub-ceos' )
			: __( 'Private preview · the site is not public yet · drafts are not for sale', 'bathtub-ceos' )
	);
	if ( $exit ) {
		printf( ' <a href="%s">%s</a>', esc_url( $exit ), esc_html__( 'Exit preview', 'bathtub-ceos' ) );
	}
	echo '</div>';
}
