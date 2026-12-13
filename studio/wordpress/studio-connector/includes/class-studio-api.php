<?php
/**
 * Server-to-server client for the Studio Command Center API. The plugin key never
 * reaches the browser.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Studio_API {

	public static function base() {
		return untrailingslashit( (string) get_option( 'studio_api_base', '' ) );
	}

	private static function key() {
		// Prefer a constant in wp-config.php over the database option.
		return defined( 'STUDIO_PLUGIN_KEY' ) ? STUDIO_PLUGIN_KEY : (string) get_option( 'studio_plugin_key', '' );
	}

	public static function configured() {
		return (bool) self::base();
	}

	/** Public catalog, cached for 10 minutes. */
	public static function catalog() {
		$cached = get_transient( 'studio_catalog' );
		if ( false !== $cached ) {
			return $cached;
		}
		if ( ! self::configured() ) {
			return null;
		}
		$res = wp_remote_get( self::base() . '/api/public/catalog', array( 'timeout' => 8 ) );
		if ( is_wp_error( $res ) || 200 !== wp_remote_retrieve_response_code( $res ) ) {
			return null;
		}
		$data = json_decode( wp_remote_retrieve_body( $res ), true );
		if ( is_array( $data ) ) {
			set_transient( 'studio_catalog', $data, 10 * MINUTE_IN_SECONDS );
		}
		return $data;
	}

	public static function concept_request( array $fields ) {
		$res = wp_remote_post( self::base() . '/api/public/concept-request', array(
			'timeout' => 12,
			'headers' => array( 'Content-Type' => 'application/json', 'X-Studio-Key' => self::key() ),
			'body'    => wp_json_encode( $fields ),
		) );
		if ( is_wp_error( $res ) ) {
			return new WP_Error( 'studio_unreachable', __( 'We could not send your request right now. Please try again shortly.', 'studio-connector' ) );
		}
		$code = wp_remote_retrieve_response_code( $res );
		if ( $code >= 400 ) {
			$body = json_decode( wp_remote_retrieve_body( $res ), true );
			$msg  = is_array( $body ) && isset( $body['error'] ) && is_string( $body['error'] ) ? $body['error'] : __( 'Please check the form and try again.', 'studio-connector' );
			return new WP_Error( 'studio_rejected', $msg );
		}
		return true;
	}

	public static function project_status( $token ) {
		$res = wp_remote_get( add_query_arg( 'token', rawurlencode( $token ), self::base() . '/api/public/project-status' ), array( 'timeout' => 8 ) );
		if ( is_wp_error( $res ) || 200 !== wp_remote_retrieve_response_code( $res ) ) {
			return null;
		}
		return json_decode( wp_remote_retrieve_body( $res ), true );
	}
}
