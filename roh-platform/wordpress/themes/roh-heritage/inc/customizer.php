<?php
/**
 * Theme options (Customizer → "ROH media & channels").
 *
 * Theme mods:
 *   roh_hero_video_src       URL of a hero video file (mp4/webm). Empty = typographic hero.
 *   roh_hero_poster          Poster image URL for the hero video.
 *   roh_hero_is_documentary  Only true when the video is real documentary footage.
 *   roh_youtube_url          YouTube channel URL for subscribe CTAs (empty = "channel pending").
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'customize_register',
	static function ( WP_Customize_Manager $wp_customize ): void {
		$wp_customize->add_section(
			'roh_media',
			array(
				'title'       => __( 'ROH media & channels', 'roh-heritage' ),
				'description' => __( 'Leave the hero video empty until real or clearly-labelled concept footage exists. Any video not marked as documentary is captioned "AI-generated concept — not documentary footage".', 'roh-heritage' ),
				'priority'    => 30,
			)
		);
		$fields = array(
			'roh_hero_video_src' => array( __( 'Hero video URL (mp4/webm)', 'roh-heritage' ), 'url', 'esc_url_raw' ),
			'roh_hero_poster'    => array( __( 'Hero video poster image URL', 'roh-heritage' ), 'url', 'esc_url_raw' ),
			'roh_youtube_url'    => array( __( 'YouTube channel URL', 'roh-heritage' ), 'url', 'esc_url_raw' ),
		);
		foreach ( $fields as $id => $f ) {
			$wp_customize->add_setting( $id, array( 'default' => '', 'sanitize_callback' => $f[2], 'capability' => 'edit_theme_options' ) );
			$wp_customize->add_control( $id, array( 'label' => $f[0], 'section' => 'roh_media', 'type' => $f[1] ) );
		}
		$wp_customize->add_setting( 'roh_hero_is_documentary', array( 'default' => false, 'sanitize_callback' => 'rest_sanitize_boolean', 'capability' => 'edit_theme_options' ) );
		$wp_customize->add_control(
			'roh_hero_is_documentary',
			array(
				'label'   => __( 'This hero video is real documentary footage (removes the AI concept caption)', 'roh-heritage' ),
				'section' => 'roh_media',
				'type'    => 'checkbox',
			)
		);
	}
);
