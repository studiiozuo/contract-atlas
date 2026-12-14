<?php
/**
 * Public helpers used by the theme. The theme checks function_exists()
 * before calling any of these, so it degrades safely without the plugin.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

/** Founder/admin (bc_view_drafts) or a valid preview link. */
function bc_core_viewer_can_preview(): bool {
	return current_user_can( BC_CAP_PREVIEW ) || (bool) BC_Preview_Links::current();
}

function bc_core_site_launched(): bool {
	return BC_Settings::get( 'site_launched' );
}

function bc_core_ordering_enabled(): bool {
	return BC_Settings::get( 'ordering_enabled' );
}

/** Link that ends a preview-link session (not shown to logged-in founders). */
function bc_core_preview_exit_url(): string {
	return BC_Preview_Links::current() ? add_query_arg( 'bc_preview_exit', '1', home_url( '/' ) ) : '';
}

/** @return array<int, array<string, mixed>> */
function bc_core_catalog_rows(): array {
	return BC_Catalog::rows();
}
