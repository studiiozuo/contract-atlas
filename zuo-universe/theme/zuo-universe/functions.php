<?php
/**
 * Zuo Universe theme bootstrap.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

define( 'ZUO_VERSION', '1.1.0' );
define( 'ZUO_DIR', get_template_directory() );
define( 'ZUO_URI', get_template_directory_uri() );

$zuo_includes = array(
	'options',
	'content-model',
	'meta-boxes',
	'environments',
	'vite',
	'setup',
	'data',
	'template-tags',
	'inquiries',
	'rest',
	'seo',
	'seed',
	'admin',
	'elementor',
);

foreach ( $zuo_includes as $zuo_file ) {
	require_once ZUO_DIR . '/inc/' . $zuo_file . '.php';
}
unset( $zuo_includes, $zuo_file );
