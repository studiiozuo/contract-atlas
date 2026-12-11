<?php
/**
 * Public PHP API (see docs/CONTRACT.md). Safe to call from themes and other plugins.
 *
 * @package ROH\Engine
 */

defined( 'ABSPATH' ) || exit;

use ROH\Engine\Audit;
use ROH\Engine\Content;
use ROH\Engine\Expeditions;
use ROH\Engine\Funding;
use ROH\Engine\Milestones;
use ROH\Engine\Money;

function roh_get_expeditions( array $args = array() ): array {
	$list = Expeditions::public_list();
	if ( ! empty( $args['status'] ) ) {
		$want = (array) $args['status'];
		$list = array_filter( $list, fn( $e ) => in_array( $e['status'], $want, true ) );
	}
	return array_values( array_map( array( Expeditions::class, 'to_public' ), $list ) );
}

function roh_get_expedition( string $expedition_id ): ?array {
	$e = Expeditions::get_raw( $expedition_id );
	return $e && Expeditions::is_publicly_visible( $e ) ? Expeditions::to_public( $e ) : null;
}

function roh_get_funding_summary( string $expedition_id ): array {
	return Funding::summary( $expedition_id );
}

function roh_get_milestones( string $expedition_id ): array {
	return Milestones::for_expedition( $expedition_id );
}

function roh_get_platform_stats(): array {
	return Funding::platform_stats();
}

function roh_get_episodes(): array {
	return Content::episodes();
}

function roh_get_relics(): array {
	return Content::relics();
}

function roh_format_money( int $minor, string $currency = 'USD' ): string {
	return Money::format( $minor, $currency );
}

function roh_is_demo_mode(): bool {
	return Funding::is_demo();
}

function roh_audit( string $action, string $object_type, string $object_id = '', array $context = array() ): void {
	Audit::log( $action, $object_type, $object_id, $context );
}

/**
 * Stable pseudonymous customer reference (HMAC of the normalised email). Never reversible to the email
 * without the site's secret salt; used only to count distinct supporters.
 */
function roh_customer_ref( string $email ): string {
	return hash_hmac( 'sha256', strtolower( trim( $email ) ), wp_salt( 'secure_auth' ) );
}
