<?php
/**
 * Four cinematic editorial collection panels (one per expedition).
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_args = array();
if ( '' !== ( $attributes['status'] ?? '' ) ) {
	$roh_args['status'] = (string) $attributes['status'];
}
$roh_exps    = roh_theme_expeditions( $roh_args );
$roh_heading = '' !== ( $attributes['heading'] ?? '' ) ? (string) $attributes['heading'] : __( 'The founding collections', 'roh-heritage' );
$roh_any_demo = false;
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-collections alignfull', 'aria-labelledby' => 'roh-collections-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner">
		<?php echo roh_theme_section_head( __( 'Active collections · Not just clothing. Living history.', 'roh-heritage' ), $roh_heading, 'h2', 'roh-collections-title' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
	<?php if ( empty( $roh_exps ) ) : ?>
		<p class="roh-inner roh-empty"><?php esc_html_e( 'No collections are published yet.', 'roh-heritage' ); ?></p>
	<?php endif; ?>
	<div class="roh-collections__list">
		<?php foreach ( $roh_exps as $roh_i => $roh_e ) : ?>
			<?php
			$roh_f        = roh_theme_funding( $roh_e['id'] );
			$roh_any_demo = $roh_any_demo || $roh_f['is_demo'];
			$roh_tid      = 'roh-panel-' . sanitize_html_class( $roh_e['id'] );
			?>
			<article class="roh-panel<?php echo 1 === $roh_i % 2 ? ' roh-panel--flip' : ''; ?>" style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ) ); ?>" aria-labelledby="<?php echo esc_attr( $roh_tid ); ?>">
				<div class="roh-panel__media">
					<?php echo roh_theme_garment_figure( $roh_e, array( 'hoodie' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				</div>
				<div class="roh-panel__body">
					<p class="roh-panel__meta">
						<span class="roh-panel__no"><?php echo esc_html( sprintf( /* translators: %s: number */ __( 'Collection %s', 'roh-heritage' ), $roh_e['number'] ) ); ?></span>
						<span class="roh-panel__country"><?php echo esc_html( $roh_e['country'] ); ?></span>
						<?php echo roh_theme_badge( roh_theme_status_label( $roh_e['status'] ), $roh_e['status'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</p>
					<h3 id="<?php echo esc_attr( $roh_tid ); ?>" class="roh-panel__title"><?php echo esc_html( $roh_e['title'] ); ?></h3>
					<?php if ( ! empty( $roh_e['original_apparel_title'] ) ) : ?>
						<p class="roh-panel__alt"><?php echo esc_html( sprintf( /* translators: %s: title printed on garments */ __( 'Apparel title: %s', 'roh-heritage' ), $roh_e['original_apparel_title'] ) ); ?></p>
					<?php endif; ?>
					<p class="roh-panel__craft"><?php echo esc_html( $roh_e['craft_category'] ); ?> · <?php echo esc_html( $roh_e['region_label'] ); ?></p>
					<p class="roh-panel__premise"><span class="roh-panel__premise-k"><?php esc_html_e( 'Documentary premise', 'roh-heritage' ); ?></span> <?php echo esc_html( $roh_e['documentary_premise'] ); ?></p>
					<?php echo roh_theme_progress( $roh_f, true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<?php echo roh_theme_next_milestone( $roh_f ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<div class="roh-panel__actions">
						<?php echo roh_theme_button( roh_theme_url( 'shop', $roh_e['collection_slug'] ), __( 'Shop collection', 'roh-heritage' ), 'primary', $roh_e['title'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php echo roh_theme_button( $roh_e['url'], __( 'View expedition', 'roh-heritage' ), 'ghost', $roh_e['title'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</div>
				</div>
			</article>
		<?php endforeach; ?>
	</div>
	<div class="roh-inner"><?php echo roh_theme_demo_label( $roh_any_demo ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
</section>
