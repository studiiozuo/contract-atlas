<?php
/**
 * Starter content import. Idempotent: existing items (matched by type + slug)
 * are never overwritten, so founder edits are safe.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/**
 * Import data/seed.json.
 *
 * @return array{created:int,skipped:int}
 */
function zuo_import_seed(): array {
	$file = ZUO_DIR . '/data/seed.json';
	$data = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions
	$out  = array( 'created' => 0, 'skipped' => 0 );
	if ( empty( $data['items'] ) ) {
		return $out;
	}
	foreach ( $data['items'] as $index => $item ) {
		$type = (string) ( $item['type'] ?? '' );
		if ( ! post_type_exists( $type ) ) {
			continue;
		}
		$existing = get_posts(
			array(
				'post_type'      => $type,
				'name'           => $item['slug'],
				'post_status'    => 'any',
				'posts_per_page' => 1,
				'fields'         => 'ids',
			)
		);
		if ( $existing ) {
			++$out['skipped'];
			continue;
		}
		$id = wp_insert_post(
			array(
				'post_type'    => $type,
				'post_status'  => 'publish',
				'post_name'    => sanitize_title( $item['slug'] ),
				'post_title'   => sanitize_text_field( $item['title'] ),
				'post_excerpt' => sanitize_textarea_field( $item['excerpt'] ?? '' ),
				'post_content' => wp_kses_post( $item['content'] ?? '' ),
				'menu_order'   => (int) $index,
			),
			true
		);
		if ( is_wp_error( $id ) ) {
			continue;
		}
		$schema = zuo_fields_for( $type );
		foreach ( (array) ( $item['fields'] ?? array() ) as $key => $value ) {
			if ( isset( $schema[ $key ] ) ) {
				update_post_meta( $id, 'zuo_' . $key, zuo_sanitize_field( $schema[ $key ], $value ) );
			}
		}
		foreach ( (array) ( $item['terms'] ?? array() ) as $tax => $terms ) {
			if ( taxonomy_exists( $tax ) ) {
				wp_set_object_terms( $id, array_map( 'sanitize_text_field', (array) $terms ), $tax );
			}
		}
		++$out['created'];
	}
	update_option( 'zuo_seeded', ZUO_VERSION );
	return $out;
}

add_action(
	'after_switch_theme',
	static function () {
		zuo_register_content_model();
		if ( ! get_option( 'zuo_seeded' ) ) {
			zuo_import_seed();
		}
	}
);
