<?php
/**
 * Relic archive preview. Unverified relics are always labelled COMING SOON — NOT YET SOURCED.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_eid    = (string) ( $attributes['expeditionId'] ?? '' );
$roh_limit  = max( 1, (int) ( $attributes['limit'] ?? 8 ) );
$roh_relics = roh_theme_relics();
if ( '' !== $roh_eid ) {
	$roh_relics = array_values( array_filter( $roh_relics, static fn( $r ) => $r['expedition_id'] === $roh_eid ) );
} else {
	// One per expedition first, so the preview spans every collection.
	$roh_seen  = array();
	$roh_first = array();
	$roh_rest  = array();
	foreach ( $roh_relics as $roh_r ) {
		if ( isset( $roh_seen[ $roh_r['expedition_id'] ] ) ) {
			$roh_rest[] = $roh_r;
		} else {
			$roh_seen[ $roh_r['expedition_id'] ] = true;
			$roh_first[] = $roh_r;
		}
	}
	$roh_relics = array_merge( $roh_first, $roh_rest );
}
$roh_relics  = array_slice( $roh_relics, 0, $roh_limit );
$roh_heading = '' !== ( $attributes['heading'] ?? '' ) ? (string) $attributes['heading'] : __( 'Every relic has a story', 'roh-heritage' );
$roh_tid     = wp_unique_id( 'roh-relics-' );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-relics alignfull', 'aria-labelledby' => $roh_tid ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner">
		<?php echo roh_theme_section_head( __( 'The relic archive', 'roh-heritage' ), $roh_heading, 'h2', $roh_tid ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<p class="roh-relics__intro"><?php esc_html_e( 'Authentic products made by the artisans we document. A relic is only offered once the maker has consented and provenance is verified — until then it is a plan, not a product.', 'roh-heritage' ); ?></p>
		<?php if ( empty( $roh_relics ) ) : ?>
			<p class="roh-empty"><?php esc_html_e( 'No relics are planned for this expedition yet.', 'roh-heritage' ); ?></p>
		<?php else : ?>
			<ul class="roh-relics__grid">
				<?php foreach ( $roh_relics as $roh_r ) : ?>
					<?php $roh_e = roh_theme_expedition( $roh_r['expedition_id'] ); ?>
					<li class="roh-relic-card" style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ?? array() ) ); ?>">
						<p class="roh-relic-card__no"><?php echo esc_html( sprintf( /* translators: 1: expedition number 2: country */ __( 'Expedition %1$s · %2$s', 'roh-heritage' ), $roh_r['expedition_id'], $roh_r['country'] ) ); ?></p>
						<h3 class="roh-relic-card__title"><a href="<?php echo esc_url( $roh_r['url'] ); ?>"><?php echo esc_html( $roh_r['name'] ); ?></a></h3>
						<?php if ( roh_theme_relic_verified( $roh_r ) ) : ?>
							<?php echo roh_theme_badge( __( 'Provenance verified', 'roh-heritage' ), 'verified' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php else : ?>
							<?php echo roh_theme_unsourced_label(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php endif; ?>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
		<p class="roh-relics__more"><?php echo roh_theme_button( roh_theme_url( 'relics' ), __( 'Enter the relic archive', 'roh-heritage' ), 'ghost' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
	</div>
</section>
