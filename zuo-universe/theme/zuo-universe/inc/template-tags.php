<?php
/**
 * Template helpers. All output is escaped at the point of printing.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** Status badge. */
function zuo_status_badge( string $status ): string {
	$label = zuo_choices( 'status' )[ $status ] ?? '';
	if ( ! $label ) {
		return '';
	}
	return sprintf( '<span class="zuo-badge zuo-badge--%1$s">%2$s</span>', esc_attr( $status ), esc_html( $label ) );
}

/** Reality badge for agents. */
function zuo_reality_badge( string $reality ): string {
	$label = zuo_choices( 'reality' )[ $reality ] ?? '';
	return $label ? sprintf( '<span class="zuo-badge zuo-badge--%1$s">%2$s</span>', esc_attr( $reality ), esc_html( $label ) ) : '';
}

/** "Awaiting material" notice for items that need founder input. */
function zuo_material_notice( int $post_id ): string {
	if ( ! (int) zuo_field( $post_id, 'needs_material' ) ) {
		return '';
	}
	return '<p class="zuo-pending" role="note">' . esc_html__( 'Awaiting founder-supplied material. Details shown are limited to what has been confirmed.', 'zuo-universe' ) . '</p>';
}

/** Print a definition list of non-empty fields. */
function zuo_print_fields( int $post_id, array $keys ): void {
	$fields = zuo_fields_for( (string) get_post_type( $post_id ) );
	$rows   = '';
	foreach ( $keys as $key => $label ) {
		$value = (string) zuo_field( $post_id, $key );
		if ( '' === trim( $value ) ) {
			continue;
		}
		$label = is_string( $label ) ? $label : ( $fields[ $key ]['label'] ?? $key );
		$rows .= '<div class="zuo-dl__row"><dt>' . esc_html( $label ) . '</dt><dd>' . nl2br( esc_html( $value ) ) . '</dd></div>';
	}
	if ( $rows ) {
		echo '<dl class="zuo-dl">' . $rows . '</dl>'; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped above.
	}
}

/** Section heading with kicker. */
function zuo_heading( string $kicker, string $title, string $tag = 'h2', string $id = '' ): void {
	printf(
		'<header class="zuo-heading"><p class="zuo-kicker">%1$s</p><%2$s class="zuo-title"%4$s>%3$s</%2$s></header>',
		esc_html( $kicker ),
		tag_escape( $tag ),
		esc_html( $title ),
		$id ? ' id="' . esc_attr( $id ) . '"' : ''
	);
}

/** A content card for any Zuo post. */
function zuo_card( WP_Post $post, array $opts = array() ): void {
	$status = (string) zuo_field( $post->ID, 'status' );
	$url    = is_post_type_viewable( $post->post_type ) ? get_permalink( $post ) : '';
	$title  = get_the_title( $post );
	echo '<article class="zuo-card" data-reveal>';
	if ( has_post_thumbnail( $post ) ) {
		echo '<div class="zuo-card__media">' . get_the_post_thumbnail( $post, 'zuo-card', array( 'loading' => 'lazy', 'decoding' => 'async' ) ) . '</div>';
	}
	echo '<div class="zuo-card__body">';
	if ( ! empty( $opts['kicker'] ) ) {
		echo '<p class="zuo-kicker">' . esc_html( $opts['kicker'] ) . '</p>';
	}
	echo '<h3 class="zuo-card__title">';
	echo $url ? '<a href="' . esc_url( $url ) . '">' . esc_html( $title ) . '</a>' : esc_html( $title );
	echo '</h3>';
	echo $status ? zuo_status_badge( $status ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput
	$excerpt = has_excerpt( $post ) ? get_the_excerpt( $post ) : (string) zuo_field( $post->ID, 'summary' );
	if ( $excerpt ) {
		echo '<p class="zuo-card__text">' . esc_html( wp_trim_words( $excerpt, 40 ) ) . '</p>';
	}
	echo zuo_material_notice( $post->ID ); // phpcs:ignore WordPress.Security.EscapeOutput
	echo '</div></article>';
}

/** Primary navigation: a menu if assigned, otherwise the environments. */
function zuo_primary_nav(): void {
	if ( has_nav_menu( 'primary' ) ) {
		wp_nav_menu(
			array(
				'theme_location' => 'primary',
				'container'      => false,
				'menu_class'     => 'zuo-nav__list',
				'depth'          => 1,
			)
		);
		return;
	}
	$current = zuo_current_environment();
	echo '<ul class="zuo-nav__list">';
	foreach ( zuo_enabled_environments() as $key => $env ) {
		if ( 'resume' === $key ) {
			continue;
		}
		printf(
			'<li><a href="%1$s"%3$s><span class="zuo-nav__index" aria-hidden="true">%4$s</span>%2$s</a></li>',
			esc_url( $env['url'] ),
			esc_html( $env['nav'] ?? $env['title'] ),
			$current === $key ? ' aria-current="page"' : '',
			esc_html( $env['index'] )
		);
	}
	echo '</ul>';
}

/**
 * Mount point for a React island. Content inside is the server-rendered fallback
 * that remains if JavaScript or WebGL is unavailable.
 */
function zuo_island_open( string $island, array $props = array(), string $class = '' ): void {
	printf(
		'<div class="zuo-island %1$s" data-island="%2$s" data-props="%3$s">',
		esc_attr( $class ),
		esc_attr( $island ),
		esc_attr( (string) wp_json_encode( $props ) )
	);
}

/** Close an island. */
function zuo_island_close(): void {
	echo '</div>';
}

/** Format seconds as m:ss or h:mm:ss. */
function zuo_format_seconds( float $seconds ): string {
	$seconds = (int) round( $seconds );
	$h       = intdiv( $seconds, 3600 );
	$m       = intdiv( $seconds % 3600, 60 );
	$s       = $seconds % 60;
	return $h ? sprintf( '%d:%02d:%02d', $h, $m, $s ) : sprintf( '%d:%02d', $m, $s );
}

/** Format money. */
function zuo_money( float $v ): string {
	return ( $v < 0 ? '−$' : '$' ) . number_format( abs( $v ), 0 );
}

/** Load a template part with arguments. */
function zuo_part( string $name, array $args = array() ): void {
	get_template_part( 'template-parts/' . $name, null, $args );
}

/** Render the inquiry form (works without JavaScript via admin-post.php). */
function zuo_inquiry_form( string $default_path = 'hire', string $context = 'nextbuild' ): void {
	zuo_part(
		'inquiry-form',
		array(
			'path'    => $default_path,
			'context' => $context,
		)
	);
}
