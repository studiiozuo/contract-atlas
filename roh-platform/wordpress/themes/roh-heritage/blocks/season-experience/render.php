<?php
/**
 * Season experience: a sticky WebGL stage (globe + garments) behind scrolling
 * destination chapters. All content lives in the HTML chapters, so the page is
 * complete and accessible when WebGL is unavailable or motion is reduced; the
 * canvas is decorative (aria-hidden) enhancement.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_season = max( 1, (int) ( $attributes['season'] ?? 1 ) );
$roh_exps   = array_values(
	array_filter(
		roh_theme_expeditions(),
		static fn( $e ) => (int) ( $e['season'] ?? 0 ) === $roh_season
	)
);
if ( empty( $roh_exps ) ) {
	return;
}
$roh_heading  = '' !== ( $attributes['heading'] ?? '' ) ? (string) $attributes['heading'] : __( 'Four crafts. Four journeys.', 'roh-heritage' );
$roh_label    = sprintf( /* translators: %s: season number */ __( 'Season %s', 'roh-heritage' ), str_pad( (string) $roh_season, 2, '0', STR_PAD_LEFT ) );
$roh_any_demo = false;
$roh_garments = array( 'tee', 'hoodie', 'pants' );

wp_enqueue_script_module( 'roh-theme-season' );

$roh_config = array(
	'land'   => get_theme_file_uri( 'assets/data/land-50m.geojson' ),
	'labels' => array(
		'drag' => __( 'Drag to turn the garments', 'roh-heritage' ),
	),
);
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-season alignfull', 'aria-labelledby' => 'roh-season-title', 'data-roh-season' => '', 'data-config' => wp_json_encode( $roh_config ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-season__sticky" aria-hidden="true">
		<canvas class="roh-season__canvas" data-roh-season-canvas></canvas>
		<div class="roh-season__vignette"></div>
		<p class="roh-season__hint" data-roh-season-hint><?php esc_html_e( 'Drag to turn · Scroll to travel', 'roh-heritage' ); ?></p>
	</div>

	<header class="roh-season__intro roh-inner">
		<p class="roh-eyebrow"><?php echo esc_html( $roh_label ); ?> · <?php esc_html_e( 'First destinations', 'roh-heritage' ); ?></p>
		<h2 id="roh-season-title" class="roh-season__title"><?php echo esc_html( $roh_heading ); ?></h2>
		<p class="roh-season__lede"><?php esc_html_e( 'Each collection is drawn from one living craft. Scroll to travel from the kilns of Jingdezhen to the looms of Afghanistan — and turn every garment to read the story printed on its back.', 'roh-heritage' ); ?></p>
		<p class="roh-season__scroll" aria-hidden="true"><span></span><?php esc_html_e( 'Scroll', 'roh-heritage' ); ?></p>
	</header>

	<nav class="roh-season__hud" aria-label="<?php echo esc_attr( sprintf( /* translators: %s: Season 01 */ __( '%s destinations', 'roh-heritage' ), $roh_label ) ); ?>">
		<ol>
			<?php foreach ( $roh_exps as $roh_e ) : ?>
				<li><a href="#season-<?php echo esc_attr( $roh_e['id'] ); ?>" data-roh-season-dot="<?php echo esc_attr( $roh_e['id'] ); ?>"><span class="roh-season__dot-no"><?php echo esc_html( $roh_e['number'] ); ?></span><span class="roh-season__dot-name"><?php echo esc_html( $roh_e['title'] ); ?></span></a></li>
			<?php endforeach; ?>
		</ol>
	</nav>

	<ol class="roh-season__chapters">
		<?php foreach ( $roh_exps as $roh_e ) : ?>
			<?php
			$roh_f        = roh_theme_funding( $roh_e['id'] );
			$roh_any_demo = $roh_any_demo || $roh_f['is_demo'];
			$roh_tex      = array();
			foreach ( $roh_garments as $roh_g ) {
				$roh_tex[ $roh_g ] = array(
					'front' => roh_theme_garment_uri( $roh_e['id'], $roh_g, 'front' ),
					'back'  => roh_theme_garment_uri( $roh_e['id'], $roh_g, 'back' ),
				);
			}
			$roh_cid = 'season-' . sanitize_html_class( $roh_e['id'] );
			?>
			<li class="roh-season__chapter" id="<?php echo esc_attr( $roh_cid ); ?>"
				data-roh-season-chapter="<?php echo esc_attr( $roh_e['id'] ); ?>"
				data-lat="<?php echo esc_attr( (string) $roh_e['lat'] ); ?>"
				data-lng="<?php echo esc_attr( (string) $roh_e['lng'] ); ?>"
				data-palette="<?php echo esc_attr( (string) wp_json_encode( $roh_e['palette'] ) ); ?>"
				data-garments="<?php echo esc_attr( (string) wp_json_encode( $roh_tex ) ); ?>"
				style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ) ); ?>">
				<article class="roh-season__card" aria-labelledby="<?php echo esc_attr( $roh_cid ); ?>-t">
					<p class="roh-season__meta">
						<span class="roh-season__no"><?php echo esc_html( sprintf( /* translators: %s: number */ __( 'Destination %s', 'roh-heritage' ), $roh_e['number'] ) ); ?></span>
						<span><?php echo esc_html( $roh_e['country'] ); ?></span>
						<?php echo roh_theme_badge( roh_theme_status_label( $roh_e['status'] ), $roh_e['status'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</p>
					<h3 id="<?php echo esc_attr( $roh_cid ); ?>-t" class="roh-season__name"><?php echo esc_html( $roh_e['title'] ); ?></h3>
					<?php if ( ! empty( $roh_e['original_apparel_title'] ) ) : ?>
						<p class="roh-season__alt"><?php echo esc_html( sprintf( /* translators: %s: title printed on garments */ __( 'Printed on the garments: %s', 'roh-heritage' ), $roh_e['original_apparel_title'] ) ); ?></p>
					<?php endif; ?>
					<p class="roh-season__craft"><?php echo esc_html( $roh_e['craft_category'] ); ?> · <?php echo esc_html( $roh_e['region_label'] ); ?></p>
					<p class="roh-season__premise"><?php echo esc_html( $roh_e['documentary_premise'] ); ?></p>
					<?php if ( empty( $roh_e['travel_authorized'] ) && 'high' === $roh_e['risk_level'] ) : ?>
						<p class="roh-season__notice"><?php esc_html_e( 'No travel authorised. Planned as remote and diaspora production pending a safety review.', 'roh-heritage' ); ?></p>
					<?php endif; ?>
					<?php echo roh_theme_progress( $roh_f, true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<div class="roh-season__actions">
						<?php echo roh_theme_button( roh_theme_url( 'shop', $roh_e['collection_slug'] ), __( 'See the collection', 'roh-heritage' ), 'primary', $roh_e['title'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php echo roh_theme_button( $roh_e['url'], __( 'The expedition', 'roh-heritage' ), 'ghost', $roh_e['title'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</div>
					<p class="roh-season__draft"><?php esc_html_e( 'Tee · Hoodie · Sweatpants — drafts, not yet for sale. Artwork shown from the founding design board.', 'roh-heritage' ); ?></p>
				</article>
				<div class="roh-season__fallback">
					<?php echo roh_theme_garment_figure( $roh_e, $roh_garments ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				</div>
			</li>
		<?php endforeach; ?>
	</ol>
	<div class="roh-inner roh-season__foot"><?php echo roh_theme_demo_label( $roh_any_demo ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
</section>
