<?php
/**
 * Vite manifest integration.
 *
 * Production: reads assets/dist/.vite/manifest.json and enqueues hashed files.
 * Development: define( 'ZUO_VITE_DEV', 'http://localhost:5173' ) in wp-config.php.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** Parsed manifest, or empty array when the frontend has not been built. */
function zuo_vite_manifest(): array {
	static $manifest = null;
	if ( null === $manifest ) {
		$file     = ZUO_DIR . '/assets/dist/.vite/manifest.json';
		$manifest = is_readable( $file ) ? (array) json_decode( (string) file_get_contents( $file ), true ) : array(); // phpcs:ignore WordPress.WP.AlternativeFunctions
	}
	return $manifest;
}

/** Whether the built frontend bundle is present. */
function zuo_frontend_available(): bool {
	return ( defined( 'ZUO_VITE_DEV' ) && ZUO_VITE_DEV ) || isset( zuo_vite_manifest()['src/main.tsx'] );
}

/** Enqueue the frontend entry. */
function zuo_vite_enqueue(): void {
	if ( defined( 'ZUO_VITE_DEV' ) && ZUO_VITE_DEV ) {
		$base = untrailingslashit( (string) ZUO_VITE_DEV );
		wp_enqueue_script_module( 'zuo-vite-client', $base . '/@vite/client', array(), null );
		wp_enqueue_script_module( 'zuo-main', $base . '/src/main.tsx', array(), null );
		return;
	}
	$manifest = zuo_vite_manifest();
	$entry    = $manifest['src/main.tsx'] ?? null;
	if ( ! $entry ) {
		return;
	}
	$dist = ZUO_URI . '/assets/dist/';
	foreach ( $entry['css'] ?? array() as $i => $css ) {
		wp_enqueue_style( 'zuo-app-' . $i, $dist . $css, array( 'zuo-main' ), null );
	}
	wp_enqueue_script_module( 'zuo-main', $dist . $entry['file'], array(), null );
}
