<?php
/**
 * Secure, unguessable, revocable preview links.
 *
 * - Tokens are 32 random bytes (base64url, 43 chars). Only a SHA-256 hash is
 *   stored, so a database leak does not leak working links.
 * - Opening /?bc_preview=<token> validates the token, sets an HttpOnly,
 *   SameSite=Lax cookie that expires with the link, and redirects to a clean
 *   URL. The cookie is re-validated against the database on every request,
 *   so revoking a link ends every session that used it immediately.
 * - Holders see drafts (read-only). They never get a WordPress account.
 * - Creation, revocation and first-open are written to the audit log.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Preview_Links {

	const QUERY_VAR = 'bc_preview';
	const COOKIE    = 'bc_preview';
	const MAX_DAYS  = 30;

	/** @var object|null|false Cached link for this request (false = checked, none). */
	private static $current = false;

	public static function table(): string {
		global $wpdb;
		return $wpdb->prefix . 'bc_preview_links';
	}

	public static function install(): void {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$charset = $wpdb->get_charset_collate();
		dbDelta(
			'CREATE TABLE ' . self::table() . " (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			token_hash char(64) NOT NULL,
			label varchar(120) NOT NULL DEFAULT '',
			created_by bigint(20) unsigned NOT NULL DEFAULT 0,
			created_at datetime NOT NULL,
			expires_at datetime NOT NULL,
			revoked_at datetime NULL,
			revoked_by bigint(20) unsigned NULL,
			opened_count int(10) unsigned NOT NULL DEFAULT 0,
			last_opened_at datetime NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY token_hash (token_hash)
		) $charset;"
		);
	}

	public static function init(): void {
		add_action( 'init', array( __CLASS__, 'maybe_open_link' ), 1 );
		add_action( 'init', array( __CLASS__, 'maybe_exit' ), 1 );
	}

	private static function hash( string $token ): string {
		return hash( 'sha256', $token );
	}

	/**
	 * Create a link. Returns the plain URL once; it cannot be recovered later.
	 *
	 * @return array{id:int,url:string,expires_at:string}|WP_Error
	 */
	public static function create( string $label, int $days = 7 ) {
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			return new WP_Error( 'bc_forbidden', __( 'Only the founder can create preview links.', 'bathtub-ceos-core' ) );
		}
		global $wpdb;
		$days    = max( 1, min( self::MAX_DAYS, $days ) );
		$token   = rtrim( strtr( base64_encode( random_bytes( 32 ) ), '+/', '-_' ), '=' ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions
		$expires = gmdate( 'Y-m-d H:i:s', time() + $days * DAY_IN_SECONDS );
		$wpdb->insert( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			self::table(),
			array(
				'token_hash' => self::hash( $token ),
				'label'      => substr( sanitize_text_field( $label ), 0, 120 ),
				'created_by' => get_current_user_id(),
				'created_at' => current_time( 'mysql', true ),
				'expires_at' => $expires,
			)
		);
		$id = (int) $wpdb->insert_id;
		BC_Audit_Log::record( 'preview_link.created', 'preview_link', $id, array( 'label' => $label, 'days' => $days ) );
		return array(
			'id'         => $id,
			'url'        => add_query_arg( self::QUERY_VAR, $token, home_url( '/' ) ),
			'expires_at' => $expires,
		);
	}

	/**
	 * @return true|WP_Error
	 */
	public static function revoke( int $id ) {
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			return new WP_Error( 'bc_forbidden', __( 'Only the founder can revoke preview links.', 'bathtub-ceos-core' ) );
		}
		global $wpdb;
		$done = $wpdb->update( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			self::table(),
			array( 'revoked_at' => current_time( 'mysql', true ), 'revoked_by' => get_current_user_id() ),
			array( 'id' => $id, 'revoked_at' => null )
		);
		if ( ! $done ) {
			return new WP_Error( 'bc_not_found', __( 'No active link with that ID.', 'bathtub-ceos-core' ) );
		}
		BC_Audit_Log::record( 'preview_link.revoked', 'preview_link', $id );
		return true;
	}

	/**
	 * @return array<int, object>
	 */
	public static function all(): array {
		global $wpdb;
		return $wpdb->get_results( 'SELECT id,label,created_by,created_at,expires_at,revoked_at,opened_count,last_opened_at FROM ' . self::table() . ' ORDER BY id DESC LIMIT 200' ); // phpcs:ignore
	}

	private static function find_valid( string $token ) {
		if ( strlen( $token ) < 40 || strlen( $token ) > 64 ) {
			return null;
		}
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::table() . ' WHERE token_hash = %s', self::hash( $token ) ) ); // phpcs:ignore
		if ( ! $row || $row->revoked_at || strtotime( $row->expires_at . ' UTC' ) <= time() ) {
			return null;
		}
		return hash_equals( $row->token_hash, self::hash( $token ) ) ? $row : null;
	}

	/**
	 * The valid link behind this request's cookie, if any.
	 */
	public static function current() {
		if ( false === self::$current ) {
			$token          = isset( $_COOKIE[ self::COOKIE ] ) ? sanitize_text_field( wp_unslash( $_COOKIE[ self::COOKIE ] ) ) : '';
			self::$current  = $token ? self::find_valid( $token ) : null;
		}
		return self::$current;
	}

	public static function maybe_open_link(): void {
		if ( empty( $_GET[ self::QUERY_VAR ] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		$token = sanitize_text_field( wp_unslash( $_GET[ self::QUERY_VAR ] ) ); // phpcs:ignore WordPress.Security.NonceVerification
		$row   = self::find_valid( $token );
		nocache_headers();
		if ( ! $row ) {
			BC_Audit_Log::record( 'preview_link.rejected', 'preview_link', 0 );
			wp_die( esc_html__( 'This preview link is invalid, expired or has been revoked. Ask the founder for a new one.', 'bathtub-ceos-core' ), esc_html__( 'Preview unavailable', 'bathtub-ceos-core' ), array( 'response' => 403 ) );
		}
		global $wpdb;
		$wpdb->query( $wpdb->prepare( 'UPDATE ' . self::table() . ' SET opened_count = opened_count + 1, last_opened_at = %s WHERE id = %d', current_time( 'mysql', true ), $row->id ) ); // phpcs:ignore
		if ( 0 === (int) $row->opened_count ) {
			BC_Audit_Log::record( 'preview_link.first_opened', 'preview_link', (int) $row->id );
		}
		setcookie(
			self::COOKIE,
			$token,
			array(
				'expires'  => strtotime( $row->expires_at . ' UTC' ),
				'path'     => COOKIEPATH ? COOKIEPATH : '/',
				'domain'   => COOKIE_DOMAIN ? COOKIE_DOMAIN : '',
				'secure'   => is_ssl(),
				'httponly' => true,
				'samesite' => 'Lax',
			)
		);
		wp_safe_redirect( remove_query_arg( self::QUERY_VAR ) );
		exit;
	}

	public static function maybe_exit(): void {
		if ( empty( $_GET['bc_preview_exit'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		setcookie( self::COOKIE, '', array( 'expires' => time() - HOUR_IN_SECONDS, 'path' => COOKIEPATH ? COOKIEPATH : '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => is_ssl() ) );
		wp_safe_redirect( remove_query_arg( 'bc_preview_exit' ) );
		exit;
	}
}
