<?php
/**
 * BATHTUB CEOs theme bootstrap.
 *
 * The visual layer (markup, CSS, JS) is generated from the preview sources by
 * scripts/build-theme.mjs. This file wires it into WordPress + WooCommerce.
 * Business rules (drafts, approvals, preview links, audit log, payments) live
 * in the bathtub-ceos-core plugin, never in the theme.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;

define( 'BC_THEME_VERSION', '0.4.7' );
define( 'BC_THEME_DIR', get_template_directory() );
define( 'BC_THEME_URI', get_template_directory_uri() );

require BC_THEME_DIR . '/inc/setup.php';
require BC_THEME_DIR . '/inc/seo.php';
require BC_THEME_DIR . '/inc/template-tags.php';
require BC_THEME_DIR . '/inc/bridge.php';
require BC_THEME_DIR . '/inc/assets.php';
