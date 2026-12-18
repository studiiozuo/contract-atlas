<?php
/**
 * Storefront setup, shared by WP-CLI (`wp bathtub setup`) and the admin
 * "Store setup" buttons (for hosts where WP-CLI is not reachable).
 *
 * Creates the Home and CEO Tools pages, sets the front page and pretty
 * permalinks. Product import lives in BC_Catalog::import() (drafts only).
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Setup {

	public static function pages(): string {
		$home = self::page( 'home', 'Home' );
		self::page( 'tools', 'CEO Tools' );
		update_option( 'show_on_front', 'page' );
		update_option( 'page_on_front', $home );
		if ( ! get_option( 'permalink_structure' ) ) {
			update_option( 'permalink_structure', '/%postname%/' );
		}
		// Pre-launch visibility is handled by this plugin (coming-soon page +
		// preview links), so WooCommerce's own coming-soon mode is turned off.
		update_option( 'woocommerce_coming_soon', 'no' );
		// Minimal personal data: no visitor source/attribution tracking cookies.
		update_option( 'woocommerce_feature_order_attribution_enabled', 'no' );
		flush_rewrite_rules();
		BC_Audit_Log::record( 'site.setup', 'site', 0 );
		return 'Pages ready: Home (front page), CEO Tools (/tools/). Shop uses the WooCommerce shop page.';
	}

	/**
	 * Point WordPress/WooCommerce at the policy pages (by slug) when not set yet,
	 * so the launch checklist and the footer find them. Publishing stays manual.
	 */
	public static function link_policies(): void {
		foreach ( array( 'wp_page_for_privacy_policy' => 'privacy-policy', 'woocommerce_terms_page_id' => 'terms-and-conditions', 'woocommerce_refund_returns_page_id' => 'refund_returns' ) as $opt => $slug ) {
			$cur = (int) get_option( $opt );
			if ( $cur && get_post( $cur ) && 'trash' !== get_post_status( $cur ) ) {
				continue;
			}
			$page = get_page_by_path( $slug );
			if ( $page ) {
				update_option( $opt, (int) $page->ID );
			}
		}
	}

	public static function is_done(): bool {
		$front = (int) get_option( 'page_on_front' );
		return 'page' === get_option( 'show_on_front' ) && $front && 'home' === get_post_field( 'post_name', $front );
	}

	private static function page( string $slug, string $title ): int {
		$p = get_page_by_path( $slug );
		if ( $p ) {
			return (int) $p->ID;
		}
		return (int) wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_name' => $slug, 'post_title' => $title, 'post_content' => '' ) );
	}
}
