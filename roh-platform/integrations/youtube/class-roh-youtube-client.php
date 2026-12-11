<?php
/**
 * ROH YouTube Data API v3 client (read-only metadata) + privacy-enhanced embeds.
 *
 * - API key from constant ROH_YOUTUBE_API_KEY, else option `roh_youtube_api_key`.
 * - Uses wp_remote_get() and caches responses in transients.
 * - Without a key it runs in FIXTURE MODE and returns clearly-labelled placeholders
 *   (never presented as real videos).
 *
 * Load from a plugin: require_once __DIR__ . '/class-roh-youtube-client.php';
 *
 * @package ROH\Integrations\YouTube
 */

namespace ROH\Integrations\YouTube;

defined( 'ABSPATH' ) || exit;

final class Client {

	public const API_URL         = 'https://www.googleapis.com/youtube/v3/videos';
	public const OPTION_KEY      = 'roh_youtube_api_key';
	public const CACHE_PREFIX    = 'roh_yt_';
	public const FIXTURE_LABEL   = 'PLACEHOLDER — no YouTube API key configured; not a real video';
	public const DEFAULT_TTL     = 12 * HOUR_IN_SECONDS;

	/** @var string */
	private $api_key;

	/** @var int */
	private $ttl;

	public function __construct( ?string $api_key = null, int $ttl = self::DEFAULT_TTL ) {
		$this->api_key = null !== $api_key ? trim( $api_key ) : self::configured_key();
		$this->ttl     = max( 60, $ttl );
	}

	public static function configured_key(): string {
		if ( defined( 'ROH_YOUTUBE_API_KEY' ) && is_string( ROH_YOUTUBE_API_KEY ) && '' !== trim( ROH_YOUTUBE_API_KEY ) ) {
			return trim( ROH_YOUTUBE_API_KEY );
		}
		$opt = get_option( self::OPTION_KEY, '' );
		return is_string( $opt ) ? trim( $opt ) : '';
	}

	public function is_fixture_mode(): bool {
		return '' === $this->api_key;
	}

	/**
	 * YouTube video IDs are 11 chars of [A-Za-z0-9_-].
	 */
	public static function is_valid_id( string $video_id ): bool {
		return 1 === preg_match( '/^[A-Za-z0-9_-]{11}$/', $video_id );
	}

	/**
	 * Fetch metadata for one video.
	 *
	 * @return array|\WP_Error Normalised array (see normalise()) or WP_Error.
	 */
	public function get_video( string $video_id ) {
		$list = $this->get_videos( array( $video_id ) );
		if ( is_wp_error( $list ) ) {
			return $list;
		}
		if ( ! isset( $list[ $video_id ] ) ) {
			return new \WP_Error( 'roh_youtube_not_found', 'Video not found or not public.', array( 'video_id' => $video_id ) );
		}
		return $list[ $video_id ];
	}

	/**
	 * Fetch metadata for up to 50 videos (API limit per request).
	 *
	 * @param string[] $video_ids
	 * @return array<string,array>|\WP_Error Keyed by video ID.
	 */
	public function get_videos( array $video_ids ) {
		$ids = array_values( array_unique( array_filter( array_map( 'strval', $video_ids ), array( __CLASS__, 'is_valid_id' ) ) ) );
		if ( empty( $ids ) ) {
			return new \WP_Error( 'roh_youtube_invalid_id', 'No valid YouTube video IDs given.' );
		}
		if ( count( $ids ) > 50 ) {
			return new \WP_Error( 'roh_youtube_too_many', 'At most 50 video IDs per request.' );
		}

		if ( $this->is_fixture_mode() ) {
			$out = array();
			foreach ( $ids as $id ) {
				$out[ $id ] = self::fixture( $id );
			}
			return $out;
		}

		sort( $ids );
		$cache_key = self::CACHE_PREFIX . md5( implode( ',', $ids ) );
		$cached    = get_transient( $cache_key );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$url = add_query_arg(
			array(
				'part' => 'snippet,contentDetails',
				'id'   => implode( ',', $ids ),
				'key'  => $this->api_key,
			),
			self::API_URL
		);

		$response = wp_remote_get(
			$url,
			array(
				'timeout' => 8,
				'headers' => array( 'Accept' => 'application/json' ),
			)
		);

		if ( is_wp_error( $response ) ) {
			return new \WP_Error( 'roh_youtube_http', 'YouTube request failed: ' . $response->get_error_message() );
		}

		$code = (int) wp_remote_retrieve_response_code( $response );
		$body = json_decode( (string) wp_remote_retrieve_body( $response ), true );

		if ( 200 !== $code || ! is_array( $body ) ) {
			$reason = is_array( $body ) && isset( $body['error']['message'] ) ? (string) $body['error']['message'] : 'HTTP ' . $code;
			// Never echo the API key back in errors.
			$reason = str_replace( $this->api_key, '[redacted]', $reason );
			return new \WP_Error( 'roh_youtube_api', 'YouTube API error: ' . $reason, array( 'status' => $code ) );
		}

		$out = array();
		foreach ( (array) ( $body['items'] ?? array() ) as $item ) {
			if ( isset( $item['id'] ) ) {
				$out[ (string) $item['id'] ] = self::normalise( $item );
			}
		}

		set_transient( $cache_key, $out, $this->ttl );
		return $out;
	}

	public function flush( array $video_ids ): void {
		$ids = array_values( array_unique( array_filter( array_map( 'strval', $video_ids ), array( __CLASS__, 'is_valid_id' ) ) ) );
		sort( $ids );
		delete_transient( self::CACHE_PREFIX . md5( implode( ',', $ids ) ) );
	}

	/**
	 * @param array $item Raw API item.
	 */
	public static function normalise( array $item ): array {
		$snippet = (array) ( $item['snippet'] ?? array() );
		$details = (array) ( $item['contentDetails'] ?? array() );
		$thumbs  = (array) ( $snippet['thumbnails'] ?? array() );
		$thumb   = '';
		foreach ( array( 'maxres', 'standard', 'high', 'medium', 'default' ) as $size ) {
			if ( ! empty( $thumbs[ $size ]['url'] ) ) {
				$thumb = (string) $thumbs[ $size ]['url'];
				break;
			}
		}
		return array(
			'id'               => (string) $item['id'],
			'title'            => (string) ( $snippet['title'] ?? '' ),
			'description'      => (string) ( $snippet['description'] ?? '' ),
			'channel_title'    => (string) ( $snippet['channelTitle'] ?? '' ),
			'published_at'     => (string) ( $snippet['publishedAt'] ?? '' ),
			'thumbnail_url'    => $thumb,
			'duration_iso'     => (string) ( $details['duration'] ?? '' ),
			'duration_seconds' => self::iso8601_duration_to_seconds( (string) ( $details['duration'] ?? '' ) ),
			'is_fixture'       => false,
			'label'            => null,
		);
	}

	public static function fixture( string $video_id ): array {
		return array(
			'id'               => $video_id,
			'title'            => self::FIXTURE_LABEL,
			'description'      => self::FIXTURE_LABEL,
			'channel_title'    => '',
			'published_at'     => '',
			'thumbnail_url'    => '',
			'duration_iso'     => '',
			'duration_seconds' => 0,
			'is_fixture'       => true,
			'label'            => self::FIXTURE_LABEL,
		);
	}

	public static function iso8601_duration_to_seconds( string $iso ): int {
		if ( ! preg_match( '/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/', $iso, $m ) ) {
			return 0;
		}
		return ( (int) ( $m[1] ?? 0 ) ) * 86400 + ( (int) ( $m[2] ?? 0 ) ) * 3600 + ( (int) ( $m[3] ?? 0 ) ) * 60 + (int) ( $m[4] ?? 0 );
	}

	/**
	 * Privacy-enhanced embed URL (youtube-nocookie.com).
	 */
	public static function embed_url( string $video_id, array $params = array() ): string {
		if ( ! self::is_valid_id( $video_id ) ) {
			return '';
		}
		$defaults = array(
			'rel'            => '0',
			'modestbranding' => '1',
			'playsinline'    => '1',
		);
		$query = array_merge( $defaults, array_map( 'strval', $params ) );
		return add_query_arg( array_map( 'rawurlencode', $query ), 'https://www.youtube-nocookie.com/embed/' . rawurlencode( $video_id ) );
	}

	/**
	 * Escaped, lazy-loaded, privacy-enhanced iframe markup.
	 */
	public static function embed_html( string $video_id, string $title, array $params = array() ): string {
		$src = self::embed_url( $video_id, $params );
		if ( '' === $src ) {
			return '';
		}
		return sprintf(
			'<div class="roh-video-embed"><iframe src="%1$s" title="%2$s" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>',
			esc_url( $src ),
			esc_attr( $title )
		);
	}
}
