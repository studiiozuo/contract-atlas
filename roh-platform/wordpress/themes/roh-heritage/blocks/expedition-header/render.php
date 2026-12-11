<?php
/**
 * Expedition header: H1, location, status, provisional overview and funding summary.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_id = roh_theme_current_expedition_id( (string) ( $attributes['expeditionId'] ?? '' ) );
$roh_e  = roh_theme_expedition( $roh_id );
if ( ! $roh_e ) {
	echo '<section class="roh-section"><h1 class="roh-section-title">' . esc_html__( 'Expedition not found', 'roh-heritage' ) . '</h1></section>';
	return;
}
$roh_f  = roh_theme_funding( $roh_e['id'] );
$roh_ep = roh_theme_episode_for( $roh_e['id'] );
?>
<header <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-exp-header alignfull' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ) ); ?>">
	<div class="roh-inner roh-exp-header__grid">
		<div class="roh-exp-header__titles">
			<p class="roh-eyebrow"><?php echo esc_html( sprintf( /* translators: 1: number 2: country */ __( 'Expedition %1$s · %2$s', 'roh-heritage' ), $roh_e['number'], $roh_e['country'] ) ); ?></p>
			<h1 class="roh-exp-header__title"><?php echo esc_html( $roh_e['title'] ); ?></h1>
			<?php if ( ! empty( $roh_e['original_apparel_title'] ) ) : ?>
				<p class="roh-panel__alt"><?php echo esc_html( sprintf( /* translators: %s: apparel title */ __( 'Apparel title: %s', 'roh-heritage' ), $roh_e['original_apparel_title'] ) ); ?></p>
			<?php endif; ?>
			<dl class="roh-facts">
				<div><dt><?php esc_html_e( 'Region', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( $roh_e['region_label'] ); ?></dd></div>
				<div><dt><?php esc_html_e( 'Craft', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( $roh_e['craft_category'] ); ?></dd></div>
				<div><dt><?php esc_html_e( 'Status', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( roh_theme_status_label( $roh_e['status'] ) ); ?></dd></div>
				<div><dt><?php esc_html_e( 'Travel', 'roh-heritage' ); ?></dt><dd><?php echo $roh_e['travel_authorized'] ? esc_html__( 'Authorized', 'roh-heritage' ) : esc_html__( 'Not authorized — pending owner approval', 'roh-heritage' ); ?></dd></div>
				<div><dt><?php esc_html_e( 'Film', 'roh-heritage' ); ?></dt><dd><?php echo $roh_ep && roh_theme_episode_released( $roh_ep ) ? esc_html__( 'Released', 'roh-heritage' ) : esc_html__( 'Not yet filmed', 'roh-heritage' ); ?></dd></div>
			</dl>
		</div>
		<div class="roh-exp-header__funding">
			<?php echo roh_theme_progress( $roh_f ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php echo roh_theme_next_milestone( $roh_f ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<p class="roh-exp-header__supporters"><?php echo esc_html( sprintf( /* translators: %s: count */ __( 'Verified supporters: %s', 'roh-heritage' ), number_format_i18n( $roh_f['supporters_verified'] ) ) ); ?></p>
			<?php echo roh_theme_demo_label( $roh_f['is_demo'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<div class="roh-panel__actions">
				<?php echo roh_theme_button( roh_theme_url( 'shop', $roh_e['collection_slug'] ), __( 'Shop collection', 'roh-heritage' ), 'primary' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<?php echo roh_theme_button( roh_theme_url( 'map' ), __( 'See on the map', 'roh-heritage' ), 'ghost' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</div>
		</div>
	</div>
	<div class="roh-inner roh-exp-header__story">
		<section aria-labelledby="roh-exp-overview">
			<h2 id="roh-exp-overview" class="roh-h3"><?php esc_html_e( 'Heritage overview', 'roh-heritage' ); ?></h2>
			<?php echo roh_theme_provisional_label(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<p><?php echo esc_html( $roh_e['heritage_overview'] ); ?></p>
		</section>
		<section aria-labelledby="roh-exp-premise">
			<h2 id="roh-exp-premise" class="roh-h3"><?php esc_html_e( 'Documentary premise', 'roh-heritage' ); ?></h2>
			<p><?php echo esc_html( $roh_e['documentary_premise'] ); ?></p>
		</section>
		<section aria-labelledby="roh-exp-sourcing">
			<h2 id="roh-exp-sourcing" class="roh-h3"><?php esc_html_e( 'Sourcing plan', 'roh-heritage' ); ?></h2>
			<p><?php echo esc_html( $roh_e['sourcing_plan'] ); ?></p>
		</section>
		<section aria-labelledby="roh-exp-risk" class="roh-exp-header__risk is-<?php echo esc_attr( $roh_e['risk_level'] ); ?>">
			<h2 id="roh-exp-risk" class="roh-h3"><?php esc_html_e( 'Safety & risk', 'roh-heritage' ); ?></h2>
			<p><?php echo esc_html( $roh_e['risk_notes'] ); ?></p>
		</section>
	</div>
</header>
