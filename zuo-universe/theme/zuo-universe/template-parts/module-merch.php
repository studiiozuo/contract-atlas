<?php
/**
 * IP gallery: merchandise and collectibles with optional 3D models.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_items = zuo_items( 'zuo_merch' );
?>
<section id="collection" class="zuo-section" aria-labelledby="zuo-merch-title">
	<div class="zuo-wrap">
		<?php zuo_heading( __( 'Merchandise & collectibles', 'zuo-universe' ), __( 'The collection', 'zuo-universe' ), 'h2', 'zuo-merch-title' ); ?>
		<p class="zuo-muted"><?php esc_html_e( 'Drag to rotate a model, or use the arrow keys when the viewer is focused. Bundled models are procedural stand-ins until product scans are supplied.', 'zuo-universe' ); ?></p>
	</div>
	<?php zuo_island_open( 'merch', array(), 'zuo-merch__stage' ); ?><?php zuo_island_close(); ?>
	<div class="zuo-wrap zuo-grid zuo-grid--4">
		<?php foreach ( $zuo_items as $zuo_m ) : ?>
			<article class="zuo-card" id="item-<?php echo esc_attr( $zuo_m->post_name ); ?>" data-reveal>
				<?php if ( has_post_thumbnail( $zuo_m ) ) : ?>
					<div class="zuo-card__media"><?php echo get_the_post_thumbnail( $zuo_m, 'zuo-card', array( 'loading' => 'lazy' ) ); ?></div>
				<?php endif; ?>
				<div class="zuo-card__body">
					<p class="zuo-kicker"><?php echo esc_html( (string) zuo_field( $zuo_m->ID, 'collection' ) ); ?></p>
					<h3 class="zuo-card__title"><a href="<?php echo esc_url( get_permalink( $zuo_m ) ); ?>"><?php echo esc_html( get_the_title( $zuo_m ) ); ?></a></h3>
					<?php echo zuo_status_badge( (string) zuo_field( $zuo_m->ID, 'status' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
					<p class="zuo-card__text"><?php echo esc_html( get_the_excerpt( $zuo_m ) ); ?></p>
					<p class="zuo-muted zuo-small"><?php echo esc_html( (string) zuo_field( $zuo_m->ID, 'ownership' ) ); ?></p>
				</div>
			</article>
		<?php endforeach; ?>
	</div>
</section>
