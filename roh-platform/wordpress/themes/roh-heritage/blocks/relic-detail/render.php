<?php
/**
 * One relic with its provenance record. Never presented as purchasable unless verified.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_route = roh_theme_route();
$roh_slug  = (string) ( $roh_route['relic'] ?? ( is_singular( 'roh_relic' ) ? get_post_field( 'post_name', get_the_ID() ) : '' ) );
$roh_r     = null;
foreach ( roh_theme_relics() as $roh_c ) {
	if ( $roh_c['slug'] === $roh_slug ) {
		$roh_r = $roh_c;
	}
}
if ( ! $roh_r ) {
	return;
}
$roh_e  = roh_theme_expedition( $roh_r['expedition_id'] );
$roh_ok = roh_theme_relic_verified( $roh_r );
$roh_na = __( 'Not recorded', 'roh-heritage' );
?>
<article <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-relic-detail' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ?? array() ) ); ?>">
	<p class="roh-eyebrow"><?php echo esc_html( sprintf( /* translators: 1: number 2: country */ __( 'Relic archive · Expedition %1$s · %2$s', 'roh-heritage' ), $roh_r['expedition_id'], $roh_r['country'] ) ); ?></p>
	<h1 class="roh-relic-detail__title"><?php echo esc_html( $roh_r['name'] ); ?></h1>
	<?php echo $roh_ok ? roh_theme_badge( __( 'Provenance verified', 'roh-heritage' ), 'verified' ) : roh_theme_unsourced_label(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<?php if ( ! empty( $roh_r['qr_notice'] ) ) : ?>
		<p class="roh-relic-detail__qr"><?php echo esc_html( (string) $roh_r['qr_notice'] ); ?></p>
	<?php endif; ?>
	<?php if ( ! $roh_ok ) : ?>
		<p class="roh-relic-detail__lede"><?php esc_html_e( 'This is a planned relic, not a product. Nothing has been sourced, no maker has been confirmed and it cannot be purchased. It will only be listed after artisan consent, supplier verification and export review.', 'roh-heritage' ); ?></p>
	<?php endif; ?>
	<h2 class="roh-h3"><?php esc_html_e( 'Provenance record', 'roh-heritage' ); ?></h2>
	<dl class="roh-facts roh-facts--table">
		<div><dt><?php esc_html_e( 'Status', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( ucfirst( str_replace( '_', ' ', $roh_r['provenance_status'] ) ) ); ?></dd></div>
		<div><dt><?php esc_html_e( 'Artisan', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( ! empty( $roh_r['artisan'] ) && $roh_ok ? ( is_array( $roh_r['artisan'] ) ? (string) ( $roh_r['artisan']['name'] ?? '' ) : (string) $roh_r['artisan'] ) : __( 'Not yet identified', 'roh-heritage' ) ); ?></dd></div>
		<div><dt><?php esc_html_e( 'Materials', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( is_string( $roh_r['materials'] ) && '' !== $roh_r['materials'] ? $roh_r['materials'] : $roh_na ); ?></dd></div>
		<div><dt><?php esc_html_e( 'Technique', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( is_string( $roh_r['technique'] ) && '' !== $roh_r['technique'] ? $roh_r['technique'] : $roh_na ); ?></dd></div>
		<div><dt><?php esc_html_e( 'Availability', 'roh-heritage' ); ?></dt><dd><?php echo $roh_ok ? esc_html__( 'See listing', 'roh-heritage' ) : esc_html__( 'Not for sale', 'roh-heritage' ); ?></dd></div>
	</dl>
	<?php if ( $roh_e ) : ?>
		<p class="roh-panel__actions">
			<?php echo roh_theme_button( $roh_e['url'], sprintf( /* translators: %s: expedition title */ __( 'Expedition: %s', 'roh-heritage' ), $roh_e['title'] ), 'ghost' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php echo roh_theme_button( roh_theme_url( 'relics', 'provenance' ), __( 'All provenance records', 'roh-heritage' ), 'ghost' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</p>
	<?php endif; ?>
</article>
