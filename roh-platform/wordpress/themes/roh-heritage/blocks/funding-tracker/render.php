<?php
/**
 * Homepage funding tracker — figures from roh_get_platform_stats() only.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_s   = roh_theme_platform_stats();
$roh_cur = (string) ( $roh_s['currency'] ?? 'USD' );
$roh_as_of = '';
if ( ! empty( $roh_s['as_of'] ) ) {
	$roh_ts    = strtotime( (string) $roh_s['as_of'] );
	$roh_as_of = $roh_ts ? wp_date( get_option( 'date_format' ) . ' H:i T', $roh_ts ) : '';
}
$roh_cells = array(
	array( __( 'Active expeditions', 'roh-heritage' ), number_format_i18n( (int) $roh_s['active_expeditions'] ), '' ),
	array( __( 'Merchandise revenue', 'roh-heritage' ), roh_theme_money( (int) $roh_s['merchandise_revenue'], $roh_cur ), __( 'Settled sales, net of refunds', 'roh-heritage' ) ),
	array( __( 'Net funds allocated', 'roh-heritage' ), roh_theme_money( (int) $roh_s['expedition_funds_allocated'], $roh_cur ), __( 'Settled allocation to expeditions', 'roh-heritage' ) ),
	array( __( 'Verified supporters', 'roh-heritage' ), number_format_i18n( (int) $roh_s['verified_supporters'] ), __( 'Distinct customers with a settled order', 'roh-heritage' ) ),
	array( __( 'Documentary milestones', 'roh-heritage' ), number_format_i18n( (int) $roh_s['documentary_milestones_achieved'] ), __( 'Achieved', 'roh-heritage' ) ),
	array( __( 'Artisan partnerships', 'roh-heritage' ), number_format_i18n( (int) $roh_s['confirmed_artisan_partnerships'] ), __( 'Confirmed, with consent', 'roh-heritage' ) ),
	array( __( 'Completed expeditions', 'roh-heritage' ), number_format_i18n( (int) $roh_s['completed_expeditions'] ), '' ),
);
$roh_heading = '' !== ( $attributes['heading'] ?? '' ) ? (string) $attributes['heading'] : __( 'The expedition ledger', 'roh-heritage' );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-tracker alignfull', 'aria-labelledby' => 'roh-tracker-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner">
		<?php echo roh_theme_section_head( __( 'Funding tracker · Open ledger', 'roh-heritage' ), $roh_heading, 'h2', 'roh-tracker-title' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<?php echo roh_theme_demo_label( (bool) $roh_s['is_demo'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<dl class="roh-tracker__grid">
			<?php foreach ( $roh_cells as $roh_c ) : ?>
				<div class="roh-tracker__cell">
					<dt class="roh-tracker__k"><?php echo esc_html( $roh_c[0] ); ?></dt>
					<dd class="roh-tracker__v"><?php echo esc_html( $roh_c[1] ); ?></dd>
					<?php if ( '' !== $roh_c[2] ) : ?>
						<dd class="roh-tracker__note"><?php echo esc_html( $roh_c[2] ); ?></dd>
					<?php endif; ?>
				</div>
			<?php endforeach; ?>
		</dl>
		<p class="roh-tracker__foot">
			<?php esc_html_e( 'Only settled, non-refunded orders count. Pending payments are never shown as available funds.', 'roh-heritage' ); ?>
			<?php if ( '' !== $roh_as_of ) : ?>
				<span class="roh-tracker__asof"><?php echo esc_html( sprintf( /* translators: %s: date */ __( 'As of %s', 'roh-heritage' ), $roh_as_of ) ); ?></span>
			<?php endif; ?>
		</p>
	</div>
</section>
