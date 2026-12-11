<?php
/**
 * Episodes and relics (public-safe shapes).
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Content {

	public const PROVENANCE = array( 'not_sourced', 'in_review', 'documents_received', 'verified', 'rejected' );

	public static function episodes(): array {
		$posts = get_posts( array( 'post_type' => 'roh_episode', 'post_status' => 'publish', 'numberposts' => 100, 'orderby' => 'menu_order', 'order' => 'ASC' ) );
		$out   = array();
		foreach ( $posts as $p ) {
			$d     = (array) get_post_meta( $p->ID, '_roh_episode', true );
			$out[] = self::episode_shape( $d, $p->ID );
		}
		if ( ! $out ) {
			foreach ( Seeder::seed_json( 'episodes.json' )['episodes'] ?? array() as $d ) {
				$out[] = self::episode_shape( $d, 0 );
			}
		}
		usort( $out, fn( $a, $b ) => $a['episode_number'] <=> $b['episode_number'] );
		return $out;
	}

	private static function episode_shape( array $d, int $post_id ): array {
		$yt = (string) ( $post_id ? get_post_meta( $post_id, '_roh_youtube_id', true ) : ( $d['youtube_video_id'] ?? '' ) );
		return array(
			'post_id'                => $post_id,
			'episode_number'         => (int) ( $d['episode_number'] ?? 0 ),
			'expedition_id'          => (string) ( $d['expedition_id'] ?? '' ),
			'title'                  => (string) ( $d['title'] ?? ( $post_id ? get_the_title( $post_id ) : '' ) ),
			'production_status'      => (string) ( $post_id ? ( get_post_meta( $post_id, '_roh_production_status', true ) ?: ( $d['production_status'] ?? 'research' ) ) : ( $d['production_status'] ?? 'research' ) ),
			'youtube_video_id'       => preg_match( '/^[A-Za-z0-9_-]{11}$/', $yt ) ? $yt : null,
			'trailer_youtube_id'     => $d['trailer_youtube_id'] ?? null,
			'trailer_is_ai_generated' => $d['trailer_is_ai_generated'] ?? null,
			'acts'                   => array_values( (array) ( $d['acts'] ?? array() ) ),
			'sources'                => array_values( (array) ( $d['sources'] ?? array() ) ),
			'notice'                 => (string) ( $d['notice'] ?? '' ),
			'url'                    => $post_id ? get_permalink( $post_id ) : null,
		);
	}

	public static function relics(): array {
		$posts = get_posts( array( 'post_type' => 'roh_relic', 'post_status' => 'publish', 'numberposts' => 200 ) );
		$out   = array();
		foreach ( $posts as $p ) {
			$out[] = self::relic_shape( (array) get_post_meta( $p->ID, '_roh_relic', true ), $p->ID );
		}
		if ( ! $out ) {
			foreach ( Seeder::seed_json( 'relics.json' )['relics'] ?? array() as $d ) {
				$out[] = self::relic_shape( $d, 0 );
			}
		}
		return $out;
	}

	/**
	 * Public relic shape. Provenance claims only appear when status is 'verified' by the owner;
	 * artisan identity only with consent on file.
	 */
	public static function relic_shape( array $d, int $post_id ): array {
		$status   = $post_id ? ( (string) get_post_meta( $post_id, '_roh_provenance_status', true ) ?: 'not_sourced' ) : (string) ( $d['provenance_status'] ?? 'not_sourced' );
		$status   = in_array( $status, self::PROVENANCE, true ) ? $status : 'not_sourced';
		$verified = 'verified' === $status;
		$consent  = ! empty( $d['artisan_consent'] );
		return array(
			'post_id'           => $post_id,
			'name'              => (string) ( $d['name'] ?? ( $post_id ? get_the_title( $post_id ) : '' ) ),
			'expedition_id'     => (string) ( $d['expedition_id'] ?? '' ),
			'country'           => (string) ( $d['country'] ?? '' ),
			'provenance_status' => $status,
			'public_label'      => $verified ? 'PROVENANCE RECORD ON FILE' : 'COMING SOON — NOT YET SOURCED',
			'available'         => $verified && (int) ( $d['inventory'] ?? 0 ) > 0,
			'artisan'           => $verified && $consent ? ( $d['artisan'] ?? null ) : null,
			'materials'         => $verified ? ( $d['materials'] ?? null ) : null,
			'technique'         => $verified ? ( $d['technique'] ?? null ) : null,
			'production_date'   => $verified ? ( $d['production_date'] ?? null ) : null,
			'shipping_origin'   => $verified ? ( $d['shipping_origin'] ?? null ) : null,
			'provenance_url'    => $verified && $post_id ? get_permalink( $post_id ) : null,
			'qr_notice'         => 'A QR code links to this product history page. It does not by itself prove authenticity; provenance relies on documented supplier records and owner verification.',
		);
	}
}
