<?php
/**
 * Custom post types for the ROH content model.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Post_Types {

	public static function register(): void {
		$types = array(
			'roh_expedition'        => array( 'Expeditions', 'Expedition', 'expeditions', 'dashicons-location-alt', true ),
			'roh_episode'           => array( 'Episodes', 'Episode', 'films', 'dashicons-video-alt3', true ),
			'roh_artisan'           => array( 'Artisans', 'Artisan', 'artisans', 'dashicons-admin-users', true ),
			'roh_relic'             => array( 'Relics', 'Relic', 'relic-archive', 'dashicons-archive', true ),
			'roh_research'          => array( 'Encyclopedia', 'Research Entry', 'encyclopedia', 'dashicons-book', true ),
			'roh_prod_update' => array( 'Production Updates', 'Production Update', 'updates', 'dashicons-megaphone', true ),
		);
		foreach ( $types as $type => list( $plural, $singular, $slug, $icon, $public ) ) {
			register_post_type(
				$type,
				array(
					'labels'          => array(
						'name'          => $plural,
						'singular_name' => $singular,
						'add_new_item'  => "Add {$singular}",
						'edit_item'     => "Edit {$singular}",
					),
					'public'          => $public,
					'show_in_rest'    => true,
					'has_archive'     => $slug,
					'rewrite'         => array( 'slug' => $slug, 'with_front' => false ),
					'menu_icon'       => $icon,
					'supports'        => array( 'title', 'editor', 'excerpt', 'thumbnail', 'custom-fields', 'revisions' ),
					'capability_type' => 'post',
					'map_meta_cap'    => true,
					'show_in_menu'    => 'roh-engine',
				)
			);
		}

		// Expedition editing is restricted to roh_manage_expeditions; artisans/relics to roh_manage_artisans.
		add_filter( 'map_meta_cap', array( __CLASS__, 'restrict_caps' ), 10, 4 );

		$meta = array(
			'roh_expedition' => array( '_roh_expedition_id' => 'string' ),
			'roh_episode'    => array( '_roh_expedition_id' => 'string', '_roh_youtube_id' => 'string', '_roh_production_status' => 'string' ),
			'roh_relic'      => array( '_roh_expedition_id' => 'string', '_roh_provenance_status' => 'string' ),
			'roh_artisan'    => array( '_roh_partnership_status' => 'string', '_roh_consent_on_file' => 'boolean' ),
		);
		foreach ( $meta as $type => $keys ) {
			foreach ( $keys as $key => $t ) {
				register_post_meta(
					$type,
					$key,
					array(
						'type'          => $t,
						'single'        => true,
						'show_in_rest'  => false,
						'auth_callback' => fn() => current_user_can( 'roh_manage_expeditions' ),
					)
				);
			}
		}
	}

	public static function restrict_caps( array $caps, string $cap, int $user_id, array $args ): array {
		if ( ! in_array( $cap, array( 'edit_post', 'delete_post', 'publish_post' ), true ) || empty( $args[0] ) ) {
			return $caps;
		}
		$type = get_post_type( (int) $args[0] );
		if ( 'roh_expedition' === $type || 'roh_episode' === $type || 'roh_prod_update' === $type ) {
			$caps[] = 'roh_manage_expeditions';
		} elseif ( 'roh_artisan' === $type || 'roh_relic' === $type ) {
			$caps[] = 'roh_manage_artisans';
		}
		return $caps;
	}
}
