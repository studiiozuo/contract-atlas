<?php
/**
 * CLI seeder (WP-CLI is optional; this script bootstraps WordPress directly).
 * Usage: php bin/seed.php /path/to/wordpress [--demo-ledger] [--publish]
 * Creates expeditions/episodes/relics as DRAFTS unless --publish is given.
 */
if ( PHP_SAPI !== 'cli' ) { exit( 1 ); }
$root = rtrim( $argv[1] ?? '', '/' );
if ( ! $root || ! is_file( $root . '/wp-load.php' ) ) { fwrite( STDERR, "Usage: php seed.php /path/to/wordpress [--demo-ledger] [--publish]\n" ); exit( 1 ); }
$_SERVER['HTTP_HOST'] = $_SERVER['HTTP_HOST'] ?? 'localhost';
require $root . '/wp-load.php';
if ( ! class_exists( 'ROH\Engine\Seeder' ) ) { fwrite( STDERR, "roh-expedition-engine is not active.\n" ); exit( 1 ); }
$admins = get_users( array( 'role' => 'administrator', 'number' => 1 ) );
if ( $admins ) { wp_set_current_user( $admins[0]->ID ); }
echo wp_json_encode( ROH\Engine\Seeder::run( in_array( '--publish', $argv, true ) ) ) . "\n";
if ( in_array( '--demo-ledger', $argv, true ) ) { echo wp_json_encode( ROH\Engine\Seeder::demo_ledger() ) . "\n"; }
