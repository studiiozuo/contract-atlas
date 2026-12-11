<?php
/**
 * Expedition index with server-side status filter (?status=active|upcoming|completed).
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

// Read-only display filter; no state change, so no nonce is needed.
$roh_status  = isset( $_GET['status'] ) ? sanitize_key( wp_unslash( $_GET['status'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
$roh_allowed = array( 'active', 'upcoming', 'completed' );
if ( ! in_array( $roh_status, $roh_allowed, true ) ) {
	$roh_status = '';
}
$roh_exps = roh_theme_expeditions( '' !== $roh_status ? array( 'status' => $roh_status ) : array() );
$roh_tabs = array(
	''          => __( 'All', 'roh-heritage' ),
	'active'    => __( 'Active', 'roh-heritage' ),
	'upcoming'  => __( 'Upcoming', 'roh-heritage' ),
	'completed' => __( 'Completed', 'roh-heritage' ),
);
$roh_demo = false;
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-index' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<nav class="roh-tabs" aria-label="<?php esc_attr_e( 'Filter expeditions by status', 'roh-heritage' ); ?>">
		<ul>
			<?php foreach ( $roh_tabs as $roh_key => $roh_label ) : ?>
				<li><a class="roh-tabs__link" href="<?php echo esc_url( roh_theme_url( 'expeditions', (string) $roh_key ) ); ?>"<?php echo $roh_key === $roh_status ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $roh_label ); ?></a></li>
			<?php endforeach; ?>
		</ul>
	</nav>
	<?php if ( empty( $roh_exps ) ) : ?>
		<p class="roh-empty">
			<?php
			echo 'completed' === $roh_status
				? esc_html__( 'No expedition has been completed yet. The first expeditions are still funding.', 'roh-heritage' )
				: esc_html__( 'No expeditions match this filter.', 'roh-heritage' );
			?>
		</p>
	<?php else : ?>
		<ul class="roh-exp-cards">
			<?php foreach ( $roh_exps as $roh_e ) : ?>
				<?php
				$roh_f    = roh_theme_funding( $roh_e['id'] );
				$roh_demo = $roh_demo || $roh_f['is_demo'];
				?>
				<li class="roh-exp-card" style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ) ); ?>">
					<p class="roh-exp-card__no"><span><?php echo esc_html( $roh_e['number'] ); ?></span> <?php echo roh_theme_badge( roh_theme_status_label( $roh_e['status'] ), $roh_e['status'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
					<h2 class="roh-exp-card__title"><a href="<?php echo esc_url( $roh_e['url'] ); ?>"><?php echo esc_html( $roh_e['title'] ); ?></a></h2>
					<p class="roh-exp-card__meta"><?php echo esc_html( $roh_e['country'] . ' · ' . $roh_e['craft_category'] ); ?></p>
					<p class="roh-exp-card__premise"><?php echo esc_html( $roh_e['documentary_premise'] ); ?></p>
					<?php echo roh_theme_progress( $roh_f, true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				</li>
			<?php endforeach; ?>
		</ul>
	<?php endif; ?>
	<?php echo roh_theme_demo_label( $roh_demo ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
</div>
