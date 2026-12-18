<?php
/**
 * One-time launch run for bathtubceos.com, authorised by the founder in chat
 * on 2026-12-18 ("do it for me"), because WP-CLI is not reachable on this host.
 *
 * Runs once, in a WP-Cron event, as the site's founder (an administrator with
 * bc_approve), through the same code paths as the admin buttons, so every step
 * is written to the audit log:
 *   1. storefront pages (BC_Setup::pages)
 *   2. Drop 001 import (drafts, never "in stock")
 *   3. Pre-release showcase on (public can browse, nothing is buyable)
 *   4. Site public on
 * It does NOT approve products, enable ordering or enable payments: those need
 * supplier confirmation and payment setup, and stay manual.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Bootstrap {

	const RUN_ID = '2026-12-18-launch';
	const OPTION = 'bc_bootstrap_done';
	const HOOK   = 'bc_bootstrap_run';

	public static function init(): void {
		add_action( self::HOOK, array( __CLASS__, 'run' ) );
		add_action( 'init', array( __CLASS__, 'maybe_schedule' ) );
	}

	public static function maybe_schedule(): void {
		if ( self::RUN_ID === get_option( self::OPTION ) || wp_next_scheduled( self::HOOK ) ) {
			return;
		}
		wp_schedule_single_event( time(), self::HOOK );
	}

	private static function founder(): int {
		foreach ( get_users( array( 'role' => 'administrator', 'orderby' => 'ID', 'order' => 'ASC', 'fields' => 'ID' ) ) as $uid ) {
			if ( user_can( (int) $uid, BC_CAP_APPROVE ) ) {
				return (int) $uid;
			}
		}
		return 0;
	}

	public static function run(): void {
		if ( self::RUN_ID === get_option( self::OPTION ) ) {
			return;
		}
		update_option( self::OPTION, self::RUN_ID . ':running', false );
		$uid = self::founder();
		if ( ! $uid ) {
			BC_Audit_Log::record( 'bootstrap.no_founder', 'site', 0, array( 'run' => self::RUN_ID ) );
			delete_option( self::OPTION );
			return;
		}
		$prev = get_current_user_id();
		wp_set_current_user( $uid );
		if ( function_exists( 'set_time_limit' ) ) {
			@set_time_limit( 600 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
		}
		$log = array( 'run' => self::RUN_ID, 'authorised' => 'founder, in chat' );

		$log['pages'] = BC_Setup::pages();
		$r            = BC_Catalog::import( true );
		$log['import'] = array( 'created' => $r['created'], 'updated' => $r['updated'], 'skipped' => $r['skipped'], 'messages' => array_slice( $r['messages'], 0, 10 ) );
		foreach ( array( 'showcase_prerelease', 'site_launched' ) as $key ) {
			$s           = BC_Settings::set( $key, true );
			$log[ $key ] = is_wp_error( $s ) ? $s->get_error_message() : 'on';
		}
		BC_Audit_Log::record( 'bootstrap.completed', 'site', 0, $log );
		update_option( self::OPTION, self::RUN_ID, false );
		wp_set_current_user( $prev );
	}
}
