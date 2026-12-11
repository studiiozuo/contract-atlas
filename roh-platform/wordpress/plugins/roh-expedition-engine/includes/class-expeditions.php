<?php
/**
 * Expedition records: stored as roh_expedition posts with structured meta.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Expeditions {

	private static ?array $cache = null;

	public const STATUSES = array( 'research', 'upcoming', 'active', 'production', 'completed', 'paused', 'cancelled' );

	public static function flush(): void {
		self::$cache = null;
	}

	/**
	 * All expeditions as raw arrays keyed by nothing (list), ordered by id.
	 */
	public static function all_raw(): array {
		if ( null !== self::$cache ) {
			return self::$cache;
		}
		$posts = get_posts(
			array(
				'post_type'        => 'roh_expedition',
				'post_status'      => array( 'publish', 'draft', 'pending', 'private' ),
				'numberposts'      => 200,
				'suppress_filters' => true,
			)
		);
		$out = array();
		foreach ( $posts as $p ) {
			$data = get_post_meta( $p->ID, '_roh_expedition', true );
			if ( ! is_array( $data ) || empty( $data['id'] ) ) {
				continue;
			}
			$data['post_id']     = $p->ID;
			$data['post_status'] = $p->post_status;
			$data['title']       = $data['title'] ?? $p->post_title;
			$out[]               = $data;
		}
		if ( ! $out ) {
			$out = Seeder::expeditions_from_seed(); // Unseeded install: read-only fixture data.
		}
		usort( $out, fn( $a, $b ) => strcmp( (string) $a['id'], (string) $b['id'] ) );
		self::$cache = $out;
		return $out;
	}

	public static function get_raw( string $id ): ?array {
		foreach ( self::all_raw() as $e ) {
			if ( (string) $e['id'] === $id ) {
				return $e;
			}
		}
		return null;
	}

	/**
	 * Public visibility. Unpublished (draft) expeditions are shown only to managers, or on
	 * non-production environments for staging review (filter roh_preview_unpublished). On a
	 * production environment drafts are never public.
	 */
	public static function is_publicly_visible( array $e ): bool {
		$status = (string) ( $e['post_status'] ?? 'publish' );
		if ( 'publish' === $status ) {
			return true;
		}
		if ( current_user_can( 'roh_manage_expeditions' ) ) {
			return true;
		}
		$non_prod = 'production' !== wp_get_environment_type();
		return (bool) apply_filters( 'roh_preview_unpublished', $non_prod, $e );
	}

	public static function public_list(): array {
		return array_values( array_filter( self::all_raw(), array( __CLASS__, 'is_publicly_visible' ) ) );
	}

	public static function find_post_id( string $id ): int {
		$q = get_posts(
			array(
				'post_type'   => 'roh_expedition',
				'post_status' => 'any',
				'meta_key'    => '_roh_expedition_id', // phpcs:ignore WordPress.DB.SlowDBQuery
				'meta_value'  => $id, // phpcs:ignore WordPress.DB.SlowDBQuery
				'numberposts' => 1,
				'fields'      => 'ids',
			)
		);
		return $q ? (int) $q[0] : 0;
	}

	/**
	 * Public-safe expedition shape (see docs/CONTRACT.md).
	 */
	public static function to_public( array $e ): array {
		$post_id = (int) ( $e['post_id'] ?? 0 );
		$url     = $post_id && 'publish' === ( $e['post_status'] ?? '' ) ? get_permalink( $post_id ) : home_url( '/expeditions/' . rawurlencode( (string) $e['slug'] ) . '/' );
		return array(
			'id'                     => (string) $e['id'],
			'post_id'                => $post_id,
			'slug'                   => (string) $e['slug'],
			'number'                 => (string) $e['id'],
			'title'                  => (string) $e['title'],
			'original_apparel_title' => $e['original_apparel_title'] ?? null,
			'season'                 => isset( $e['season'] ) ? (int) $e['season'] : null,
			'country'                => (string) $e['country'],
			'continent'              => (string) $e['continent'],
			'region_label'           => (string) ( $e['region_label'] ?? '' ),
			'lat'                    => (float) $e['lat'],
			'lng'                    => (float) $e['lng'],
			'location_status'        => (string) ( $e['location_status'] ?? 'provisional' ),
			'craft_category'         => (string) $e['craft_category'],
			'status'                 => (string) $e['status'],
			'palette'                => array_values( (array) ( $e['palette'] ?? array() ) ),
			'documentary_premise'    => (string) $e['documentary_premise'],
			'heritage_overview'      => (string) ( $e['heritage_overview'] ?? '' ),
			'potential_products'     => array_values( (array) ( $e['potential_products'] ?? array() ) ),
			'sourcing_plan'          => (string) ( $e['sourcing_plan'] ?? '' ),
			'risk_level'             => (string) ( $e['risk_level'] ?? 'standard' ),
			'risk_notes'             => (string) ( $e['risk_notes'] ?? '' ),
			'travel_authorized'      => ! empty( $e['travel_authorized'] ),
			'documentary_available'  => self::documentary_available( (string) $e['id'] ),
			'episode_id'             => self::episode_post_id( (string) $e['id'] ) ?: null,
			'collection_slug'        => (string) $e['slug'],
			'allocation_pct'         => (int) ( $e['allocation_bp'] ?? Settings::get( 'allocation_bp' ) ),
			'budget_target'          => (int) ( $e['budget_target'] ?? 0 ),
			'currency'               => (string) ( $e['currency'] ?? Settings::get( 'currency' ) ),
			'url'                    => $url,
		);
	}

	public static function episode_post_id( string $exp_id ): int {
		$q = get_posts(
			array(
				'post_type'   => 'roh_episode',
				'post_status' => 'publish',
				'meta_key'    => '_roh_expedition_id', // phpcs:ignore WordPress.DB.SlowDBQuery
				'meta_value'  => $exp_id, // phpcs:ignore WordPress.DB.SlowDBQuery
				'numberposts' => 1,
				'fields'      => 'ids',
			)
		);
		return $q ? (int) $q[0] : 0;
	}

	public static function documentary_available( string $exp_id ): bool {
		$ep = self::episode_post_id( $exp_id );
		return $ep > 0 && '' !== (string) get_post_meta( $ep, '_roh_youtube_id', true ) && 'released' === get_post_meta( $ep, '_roh_production_status', true );
	}

	/**
	 * Update an expedition's structured record (owner action).
	 *
	 * @return true|\WP_Error
	 */
	public static function update( string $id, array $changes ) {
		if ( ! current_user_can( 'roh_manage_expeditions' ) ) {
			return new \WP_Error( 'roh_forbidden', 'Not allowed.', array( 'status' => 403 ) );
		}
		$post_id = self::find_post_id( $id );
		if ( ! $post_id ) {
			return new \WP_Error( 'roh_not_found', 'Expedition not found.', array( 'status' => 404 ) );
		}
		$data    = (array) get_post_meta( $post_id, '_roh_expedition', true );
		$allowed = array( 'status', 'allocation_bp', 'budget_target', 'risk_level', 'risk_notes', 'region_label', 'documentary_premise', 'heritage_overview', 'sourcing_plan' );
		$before  = array_intersect_key( $data, array_flip( $allowed ) );
		foreach ( $allowed as $k ) {
			if ( ! array_key_exists( $k, $changes ) ) {
				continue;
			}
			$v = $changes[ $k ];
			if ( 'status' === $k && ! in_array( $v, self::STATUSES, true ) ) {
				return new \WP_Error( 'roh_invalid', 'Invalid status.', array( 'status' => 422 ) );
			}
			if ( 'allocation_bp' === $k ) {
				$v = max( 0, min( 10000, (int) $v ) );
			} elseif ( 'budget_target' === $k ) {
				$v = max( 0, (int) $v );
			} else {
				$v = sanitize_textarea_field( (string) $v );
			}
			$data[ $k ] = $v;
		}
		// Travel authorisation is never toggled through this method (needs approval workflow).
		update_post_meta( $post_id, '_roh_expedition', $data );
		self::flush();
		Audit::log( 'expedition_updated', 'expedition', $id, array( 'before' => $before, 'after' => array_intersect_key( $data, array_flip( $allowed ) ) ) );
		return true;
	}
}
