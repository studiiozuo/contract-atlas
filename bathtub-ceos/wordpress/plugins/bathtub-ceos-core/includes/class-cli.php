<?php
/**
 * WP-CLI: `wp bathtub …`
 *
 * Deliberately has no approve/publish/launch commands: those need a founder
 * clicking through the checklist in wp-admin.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_CLI {

	/**
	 * Import a Bathtub Radar scan (radar.json from `npm run radar`) into the admin Radar screen.
	 *
	 * ## OPTIONS
	 *
	 * <file>
	 * : Path to radar.json.
	 *
	 * ## EXAMPLES
	 *     wp bathtub radar-import preview/assets/data/radar.json
	 *
	 * @subcommand radar-import
	 */
	public function radar_import( array $args ): void {
		$file = $args[0] ?? '';
		if ( ! is_readable( $file ) ) {
			WP_CLI::error( "Can't read {$file}" );
		}
		$r = BC_Radar::import( (string) file_get_contents( $file ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		if ( is_wp_error( $r ) ) {
			WP_CLI::error( $r->get_error_message() );
		}
		WP_CLI::success( $r . '. View it under BATHTUB CEOs → Radar.' );
	}

	/**
	 * Create the storefront pages, set the homepage and pretty permalinks.
	 *
	 * ## EXAMPLES
	 *     wp bathtub setup
	 */
	public function setup(): void {
		$home = self::page( 'home', 'Home' );
		self::page( 'studio', 'CEO Studio' );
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
		WP_CLI::success( 'Pages ready: Home (front page), CEO Studio (/studio/), CEO Tools (/tools/). Shop uses the WooCommerce shop page.' );
	}

	/**
	 * Import Drop 001 as DRAFT variable products (idempotent, matched by SKU).
	 *
	 * ## OPTIONS
	 * [--skip-images]
	 * : Do not copy mockup images into the media library.
	 *
	 * ## EXAMPLES
	 *     wp bathtub import
	 */
	public function import( $args, $assoc ): void {
		$r = BC_Catalog::import( empty( $assoc['skip-images'] ) );
		foreach ( $r['messages'] as $m ) {
			WP_CLI::warning( $m );
		}
		WP_CLI::success( sprintf( 'Created %d, updated %d, skipped %d. All new products are drafts; supplier status unconfirmed.', $r['created'], $r['updated'], $r['skipped'] ) );
	}

	/**
	 * Show the latest audit log entries.
	 *
	 * ## OPTIONS
	 * [--limit=<n>]
	 * : How many. Default 20.
	 *
	 * [--format=<format>]
	 * : table, csv or json. Default table.
	 */
	public function audit( $args, $assoc ): void {
		$rows = BC_Audit_Log::query( (int) ( $assoc['limit'] ?? 20 ) );
		WP_CLI\Utils\format_items( $assoc['format'] ?? 'table', array_map( 'get_object_vars', $rows ), array( 'id', 'created_at', 'actor', 'action', 'object_type', 'object_id', 'details' ) );
	}

	/**
	 * Show launch switches and what each still needs.
	 */
	public function status(): void {
		$items = array();
		foreach ( array_keys( BC_Settings::DEFAULTS ) as $k ) {
			$items[] = array( 'switch' => $k, 'on' => BC_Settings::get( $k ) ? 'yes' : 'no', 'missing' => implode( ' ', BC_Settings::preconditions( $k ) ) );
		}
		WP_CLI\Utils\format_items( 'table', $items, array( 'switch', 'on', 'missing' ) );
	}

	private static function page( string $slug, string $title ): int {
		$p = get_page_by_path( $slug );
		if ( $p ) {
			return (int) $p->ID;
		}
		return (int) wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_name' => $slug, 'post_title' => $title, 'post_content' => '' ) );
	}
}

WP_CLI::add_command( 'bathtub', 'BC_CLI' );
