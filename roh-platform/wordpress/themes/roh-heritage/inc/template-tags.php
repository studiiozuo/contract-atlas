<?php
/**
 * Reusable rendering helpers. All return escaped HTML strings.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

/**
 * Honesty label: demo figures.
 *
 * @param bool $is_demo Whether to render.
 */
function roh_theme_demo_label( bool $is_demo ): string {
	if ( ! $is_demo ) {
		return '';
	}
	return '<p class="roh-label roh-label--demo" role="note">' . esc_html__( 'DEMO DATA — not real transactions', 'roh-heritage' ) . '</p>';
}

/**
 * Honesty label: unreviewed facts.
 */
function roh_theme_provisional_label(): string {
	return '<p class="roh-label roh-label--provisional" role="note">' . esc_html__( 'Provisional — pending cultural research review', 'roh-heritage' ) . '</p>';
}

/**
 * Honesty label: unsourced relic.
 */
function roh_theme_unsourced_label(): string {
	return '<span class="roh-label roh-label--unsourced">' . esc_html__( 'COMING SOON — NOT YET SOURCED', 'roh-heritage' ) . '</span>';
}

/**
 * Small condensed badge.
 *
 * @param string $text    Text.
 * @param string $variant Modifier.
 */
function roh_theme_badge( string $text, string $variant = '' ): string {
	$class = 'roh-badge' . ( '' !== $variant ? ' roh-badge--' . sanitize_html_class( $variant ) : '' );
	return '<span class="' . esc_attr( $class ) . '">' . esc_html( $text ) . '</span>';
}

/**
 * Inline CSS custom properties for an expedition palette (validated hex only).
 *
 * @param array<int,string> $palette Hex colours.
 */
function roh_theme_palette_style( array $palette ): string {
	$fallback = array( '#242421', '#E5D2B1', '#121210', '#8D7653' );
	$css      = array();
	for ( $i = 0; $i < 4; $i++ ) {
		$c = $palette[ $i ] ?? $fallback[ $i ];
		if ( ! is_string( $c ) || ! preg_match( '/^#[0-9a-fA-F]{3,8}$/', $c ) ) {
			$c = $fallback[ $i ];
		}
		$css[] = '--roh-p' . ( $i + 1 ) . ':' . $c;
	}
	return implode( ';', $css );
}

/**
 * Typographic design-board placeholder. The founding apparel boards have not
 * been uploaded, so no garment artwork is drawn or generated.
 *
 * @param array<string,mixed> $e       Expedition.
 * @param string              $context Optional product type line.
 */
function roh_theme_board_placeholder( array $e, string $context = '' ): string {
	$swatches = '';
	foreach ( array_slice( (array) $e['palette'], 0, 4 ) as $hex ) {
		$swatches .= '<span class="roh-board__swatch" style="background:' . esc_attr( $hex ) . '" title="' . esc_attr( $hex ) . '"></span>';
	}
	$html  = '<figure class="roh-board" style="' . esc_attr( roh_theme_palette_style( (array) $e['palette'] ) ) . '">';
	$html .= '<div class="roh-board__frame" role="img" aria-label="' . esc_attr(
		sprintf(
			/* translators: %s: collection title */
			__( 'Placeholder for the %s design board — artwork not yet uploaded', 'roh-heritage' ),
			(string) $e['title']
		)
	) . '">';
	$html .= '<span class="roh-board__no">' . esc_html( sprintf( /* translators: %s: number */ __( 'Collection %s', 'roh-heritage' ), (string) $e['number'] ) ) . '</span>';
	$html .= '<span class="roh-board__title">' . esc_html( (string) $e['title'] ) . '</span>';
	if ( '' !== $context ) {
		$html .= '<span class="roh-board__context">' . esc_html( $context ) . '</span>';
	}
	$html .= '<span class="roh-board__swatches" aria-hidden="true">' . $swatches . '</span>';
	$html .= '</div>';
	$html .= '<figcaption class="roh-board__caption">' . esc_html__( 'Design board pending upload — assets/references/', 'roh-heritage' ) . '</figcaption>';
	$html .= '</figure>';
	return $html;
}

/**
 * Funding progress bar: settled allocation only drives the bar; pending is shown separately.
 *
 * @param array<string,mixed> $f       Funding summary.
 * @param bool                $compact Compact variant.
 */
function roh_theme_progress( array $f, bool $compact = false ): string {
	$currency = (string) $f['currency'];
	$pct      = (float) $f['progress_pct'];
	if ( $pct <= 0 && $f['budget_target'] > 0 ) {
		$pct = min( 100, $f['allocated_settled'] / $f['budget_target'] * 100 );
	}
	$pct_label = number_format_i18n( $pct, $pct > 0 && $pct < 1 ? 1 : 0 ) . '%';
	$settled   = roh_theme_money( (int) $f['allocated_settled'], $currency );
	$target    = roh_theme_money( (int) $f['budget_target'], $currency );

	$html  = '<div class="roh-progress' . ( $compact ? ' roh-progress--compact' : '' ) . '">';
	$html .= '<div class="roh-progress__head"><span class="roh-progress__label">' . esc_html__( 'Verified expedition funds', 'roh-heritage' ) . '</span>';
	$html .= '<span class="roh-progress__value">' . esc_html( $pct_label ) . '</span></div>';
	$html .= '<div class="roh-progress__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' . esc_attr( (string) round( $pct, 1 ) ) . '" aria-label="' . esc_attr(
		sprintf(
			/* translators: 1: settled amount 2: target */
			__( '%1$s settled of %2$s target', 'roh-heritage' ),
			$settled,
			$target
		)
	) . '"><span class="roh-progress__fill" style="width:' . esc_attr( (string) round( $pct, 2 ) ) . '%"></span></div>';
	$html .= '<p class="roh-progress__figures"><strong>' . esc_html( $settled ) . '</strong> ' . esc_html(
		sprintf(
			/* translators: %s: target amount */
			__( 'settled of %s target', 'roh-heritage' ),
			$target
		)
	) . '</p>';
	$html .= '<p class="roh-progress__pending">' . esc_html(
		sprintf(
			/* translators: %s: pending amount */
			__( '+ %s pending settlement — not yet available', 'roh-heritage' ),
			roh_theme_money( (int) $f['allocated_pending'], $currency )
		)
	) . '</p>';
	$html .= '</div>';
	return $html;
}

/**
 * Next milestone line.
 *
 * @param array<string,mixed> $f Funding summary.
 */
function roh_theme_next_milestone( array $f ): string {
	$m = $f['next_milestone'] ?? null;
	if ( ! is_array( $m ) || empty( $m['label'] ) ) {
		return '<p class="roh-next">' . esc_html__( 'All funding milestones reached or none configured.', 'roh-heritage' ) . '</p>';
	}
	return '<p class="roh-next"><span class="roh-next__k">' . esc_html__( 'Next milestone', 'roh-heritage' ) . '</span> <span class="roh-next__v">' . esc_html( (string) $m['label'] ) . '</span> <span class="roh-next__r">' . esc_html(
		sprintf(
			/* translators: 1: remaining amount 2: threshold */
			__( '%1$s to go of %2$s', 'roh-heritage' ),
			roh_theme_money( (int) ( $m['remaining'] ?? 0 ), (string) $f['currency'] ),
			roh_theme_money( (int) ( $m['threshold'] ?? 0 ), (string) $f['currency'] )
		)
	) . '</span></p>';
}

/**
 * Button link.
 *
 * @param string $url     URL.
 * @param string $text    Label.
 * @param string $variant primary|ghost.
 * @param string $extra   Extra accessible text appended visually hidden.
 */
function roh_theme_button( string $url, string $text, string $variant = 'primary', string $extra = '' ): string {
	$sr = '' !== $extra ? '<span class="screen-reader-text"> ' . esc_html( $extra ) . '</span>' : '';
	return '<a class="roh-btn roh-btn--' . esc_attr( $variant ) . '" href="' . esc_url( $url ) . '">' . esc_html( $text ) . $sr . '</a>';
}

/**
 * Section heading block used by most ROH blocks.
 *
 * @param string $eyebrow Condensed label.
 * @param string $title   Serif heading.
 * @param string $tag     h1|h2|h3.
 * @param string $id      Optional id.
 */
function roh_theme_section_head( string $eyebrow, string $title, string $tag = 'h2', string $id = '' ): string {
	$tag  = in_array( $tag, array( 'h1', 'h2', 'h3' ), true ) ? $tag : 'h2';
	$html = '<header class="roh-section-head">';
	if ( '' !== $eyebrow ) {
		$html .= '<p class="roh-eyebrow">' . esc_html( $eyebrow ) . '</p>';
	}
	$html .= '<' . $tag . ( '' !== $id ? ' id="' . esc_attr( $id ) . '"' : '' ) . ' class="roh-section-title">' . esc_html( $title ) . '</' . $tag . '>';
	$html .= '</header>';
	return $html;
}

/**
 * Wrapper attributes for a dynamic block, tolerant of being called outside block rendering.
 *
 * @param array<string,string> $extra Extra attributes.
 */
function roh_theme_wrapper_attrs( array $extra = array() ): string {
	if ( class_exists( 'WP_Block_Supports' ) && null !== WP_Block_Supports::$block_to_render ) {
		return get_block_wrapper_attributes( $extra );
	}
	$out = array();
	foreach ( $extra as $k => $v ) {
		$out[] = esc_attr( $k ) . '="' . esc_attr( $v ) . '"';
	}
	return implode( ' ', $out );
}
