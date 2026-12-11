<?php
/**
 * Single product: expedition context, funding explanation, size guide,
 * materials, care and shipping estimates. No measurements or materials are
 * invented: they are marked pending sample approval.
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
$roh_ep  = roh_theme_episode_for( $roh_e['id'] );
$roh_pct = rtrim( rtrim( number_format( $roh_e['allocation_pct'] / 100, 2, '.', '' ), '0' ), '.' ) . '%';
$roh_sizes = array( 'S', 'M', 'L', 'XL', '2XL', '3XL' );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-pep', 'aria-label' => __( 'Collection and expedition details', 'roh-heritage' ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ) ); ?>">
	<div class="roh-pep__grid">
		<section class="roh-pep__block" aria-labelledby="roh-pep-history">
			<h2 id="roh-pep-history" class="roh-h3"><?php echo esc_html( sprintf( /* translators: 1: number 2: title */ __( 'Collection %1$s history — %2$s', 'roh-heritage' ), $roh_e['number'], $roh_e['title'] ) ); ?></h2>
			<?php echo roh_theme_provisional_label(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<p><?php echo esc_html( $roh_e['heritage_overview'] ); ?></p>
			<p><a href="<?php echo esc_url( $roh_e['url'] ); ?>"><?php esc_html_e( 'Read the expedition file', 'roh-heritage' ); ?></a></p>
		</section>

		<section class="roh-pep__block" aria-labelledby="roh-pep-fund">
			<h2 id="roh-pep-fund" class="roh-h3"><?php esc_html_e( 'How this purchase funds the expedition', 'roh-heritage' ); ?></h2>
			<p><?php echo esc_html( sprintf( /* translators: 1: percent 2: expedition title */ __( '%1$s of the net merchandise contribution from this item — what remains after production, fulfilment, payment fees, taxes and any refund — is allocated to the %2$s expedition once your order has settled. It is not %1$s of the price you pay.', 'roh-heritage' ), $roh_pct, $roh_e['title'] ) ); ?></p>
			<?php echo roh_theme_progress( $roh_f, true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php echo roh_theme_next_milestone( $roh_f ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php echo roh_theme_demo_label( $roh_f['is_demo'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</section>

		<?php if ( $roh_ep ) : ?>
			<section class="roh-pep__block" aria-labelledby="roh-pep-film">
				<h2 id="roh-pep-film" class="roh-h3"><?php esc_html_e( 'Related documentary', 'roh-heritage' ); ?></h2>
				<p class="roh-pep__ep"><a href="<?php echo esc_url( $roh_ep['url'] ); ?>"><?php echo esc_html( $roh_ep['title'] ); ?></a></p>
				<p><?php echo roh_theme_episode_released( $roh_ep ) ? esc_html__( 'Now released.', 'roh-heritage' ) : esc_html( '' !== $roh_ep['notice'] ? $roh_ep['notice'] : __( 'Not yet released.', 'roh-heritage' ) ); ?></p>
				<ol class="roh-pep__acts">
					<?php foreach ( $roh_ep['acts'] as $roh_act ) : ?>
						<li><span><?php echo esc_html( (string) ( $roh_act['numeral'] ?? '' ) ); ?></span> <?php echo esc_html( (string) ( $roh_act['title'] ?? '' ) ); ?></li>
					<?php endforeach; ?>
				</ol>
			</section>
		<?php endif; ?>

		<section class="roh-pep__block roh-pep__block--wide" aria-labelledby="roh-pep-size">
			<h2 id="roh-pep-size" class="roh-h3"><?php esc_html_e( 'Size guide', 'roh-heritage' ); ?></h2>
			<div class="roh-table-wrap">
				<table class="roh-table">
					<caption><?php esc_html_e( 'Garment measurements are published after sample approval. TBC = to be confirmed.', 'roh-heritage' ); ?></caption>
					<thead><tr><th scope="col"><?php esc_html_e( 'Size', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Chest width', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Body length', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Sleeve / inseam', 'roh-heritage' ); ?></th></tr></thead>
					<tbody>
						<?php foreach ( $roh_sizes as $roh_size ) : ?>
							<tr><th scope="row"><?php echo esc_html( $roh_size ); ?></th><td><?php esc_html_e( 'TBC', 'roh-heritage' ); ?></td><td><?php esc_html_e( 'TBC', 'roh-heritage' ); ?></td><td><?php esc_html_e( 'TBC', 'roh-heritage' ); ?></td></tr>
						<?php endforeach; ?>
					</tbody>
				</table>
			</div>
		</section>

		<section class="roh-pep__block" aria-labelledby="roh-pep-mat">
			<h2 id="roh-pep-mat" class="roh-h3"><?php esc_html_e( 'Materials', 'roh-heritage' ); ?></h2>
			<p><?php esc_html_e( 'Pending sample approval. Fabric composition, weight and print method will be listed once the production sample is approved.', 'roh-heritage' ); ?></p>
		</section>

		<section class="roh-pep__block" aria-labelledby="roh-pep-care">
			<h2 id="roh-pep-care" class="roh-h3"><?php esc_html_e( 'Care', 'roh-heritage' ); ?></h2>
			<p class="roh-label roh-label--provisional"><?php esc_html_e( 'Provisional guidance — the sewn-in care label is final', 'roh-heritage' ); ?></p>
			<ul class="roh-list">
				<li><?php esc_html_e( 'Wash cold, inside out, with similar colours.', 'roh-heritage' ); ?></li>
				<li><?php esc_html_e( 'Do not iron directly on printed or raised areas.', 'roh-heritage' ); ?></li>
				<li><?php esc_html_e( 'Line dry or tumble dry low.', 'roh-heritage' ); ?></li>
			</ul>
		</section>

		<section class="roh-pep__block" aria-labelledby="roh-pep-ship">
			<h2 id="roh-pep-ship" class="roh-h3"><?php esc_html_e( 'Shipping estimates', 'roh-heritage' ); ?></h2>
			<p class="roh-label roh-label--provisional"><?php esc_html_e( 'Estimates only — placeholder ranges until the fulfilment partner is confirmed; not guaranteed delivery dates', 'roh-heritage' ); ?></p>
			<ul class="roh-list">
				<li><?php esc_html_e( 'Made to order: estimated 5–10 business days to produce before dispatch.', 'roh-heritage' ); ?></li>
				<li><?php esc_html_e( 'Domestic delivery: estimated 3–7 business days after dispatch.', 'roh-heritage' ); ?></li>
				<li><?php esc_html_e( 'International delivery: estimated 7–21 business days after dispatch; duties may apply.', 'roh-heritage' ); ?></li>
			</ul>
		</section>
	</div>
</section>
