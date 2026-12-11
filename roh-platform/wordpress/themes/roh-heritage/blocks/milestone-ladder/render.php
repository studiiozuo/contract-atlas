<?php
/**
 * Six-step milestone ladder for one expedition.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_id = roh_theme_current_expedition_id( (string) ( $attributes['expeditionId'] ?? '' ) );
$roh_e  = roh_theme_expedition( $roh_id );
if ( ! $roh_e ) {
	return;
}
$roh_f   = roh_theme_funding( $roh_e['id'] );
$roh_ms  = roh_theme_milestones( $roh_e['id'] );
$roh_tid = wp_unique_id( 'roh-ladder-' );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-ladder', 'aria-labelledby' => $roh_tid ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php echo roh_theme_section_head( __( 'Funding milestones', 'roh-heritage' ), __( 'The milestone ladder', 'roh-heritage' ), 'h2', $roh_tid ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<p class="roh-ladder__intro"><?php esc_html_e( 'Thresholds count settled expedition allocation only. Reaching one makes the next stage eligible for review; it never triggers bookings or spending automatically.', 'roh-heritage' ); ?></p>
	<ol class="roh-ladder__list">
		<?php foreach ( $roh_ms as $roh_i => $roh_m ) : ?>
			<li class="roh-ladder__step is-<?php echo esc_attr( str_replace( '_', '-', $roh_m['status'] ) ); ?>">
				<span class="roh-ladder__no" aria-hidden="true"><?php echo esc_html( str_pad( (string) ( $roh_i + 1 ), 2, '0', STR_PAD_LEFT ) ); ?></span>
				<div class="roh-ladder__body">
					<h3 class="roh-ladder__label"><?php echo esc_html( $roh_m['label'] ); ?></h3>
					<p class="roh-ladder__threshold"><?php echo esc_html( roh_theme_money( $roh_m['threshold'], $roh_f['currency'] ) ); ?></p>
					<?php if ( '' !== $roh_m['unlocks'] ) : ?>
						<p class="roh-ladder__unlocks"><?php echo esc_html( $roh_m['unlocks'] ); ?></p>
					<?php endif; ?>
				</div>
				<?php echo roh_theme_badge( roh_theme_milestone_status_label( $roh_m['status'] ), 'ms-' . str_replace( '_', '-', $roh_m['status'] ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</li>
		<?php endforeach; ?>
	</ol>
	<?php echo roh_theme_demo_label( $roh_f['is_demo'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
</section>
