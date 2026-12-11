<?php
/**
 * Page title (H1) that works for real pages, archives and theme fallback routes.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_route = roh_theme_route();
$roh_title = (string) ( $attributes['title'] ?? '' );
if ( '' === $roh_title ) {
	if ( ! empty( $roh_route['title'] ) ) {
		$roh_title = (string) $roh_route['title'];
	} elseif ( is_singular() ) {
		$roh_title = single_post_title( '', false );
	} elseif ( is_search() ) {
		/* translators: %s: search query */
		$roh_title = sprintf( __( 'Search: %s', 'roh-heritage' ), get_search_query() );
	} elseif ( is_archive() ) {
		$roh_title = wp_strip_all_tags( get_the_archive_title() );
	} elseif ( is_home() ) {
		$roh_title = __( 'Field notes', 'roh-heritage' );
	}
}
// A non-empty, real page title (e.g. a Page named differently) wins over the template default.
if ( is_page() && '' !== single_post_title( '', false ) && empty( $roh_route ) ) {
	$roh_title = single_post_title( '', false );
}
$roh_eyebrow = (string) ( $attributes['eyebrow'] ?? '' );
$roh_intro   = (string) ( $attributes['intro'] ?? '' );
?>
<header <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-page-head' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php if ( '' !== $roh_eyebrow ) : ?>
		<p class="roh-eyebrow"><?php echo esc_html( $roh_eyebrow ); ?></p>
	<?php endif; ?>
	<h1 class="roh-page-head__title"><?php echo esc_html( $roh_title ); ?></h1>
	<?php if ( '' !== $roh_intro ) : ?>
		<p class="roh-page-head__intro"><?php echo esc_html( $roh_intro ); ?></p>
	<?php endif; ?>
</header>
