<?php
/**
 * Founder timeline. Dates are shown only when marked verified.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_items = zuo_items( 'zuo_timeline' );
?>
<section id="timeline" class="zuo-section" aria-labelledby="zuo-tl-title">
	<div class="zuo-wrap">
		<?php zuo_heading( __( 'Founder timeline', 'zuo-universe' ), __( 'Convergence', 'zuo-universe' ), 'h2', 'zuo-tl-title' ); ?>
		<p class="zuo-muted"><?php esc_html_e( 'Engineering, commerce, creative direction and artificial intelligence — one professional evolution. Dates appear once verified.', 'zuo-universe' ); ?></p>
	</div>
	<?php zuo_island_open( 'timeline', array(), 'zuo-timeline' ); ?>
	<ol class="zuo-timeline__track" tabindex="0" aria-label="<?php esc_attr_e( 'Timeline (scrolls horizontally)', 'zuo-universe' ); ?>">
		<?php foreach ( $zuo_items as $zuo_i => $zuo_t ) : ?>
			<?php $zuo_verified = (int) zuo_field( $zuo_t->ID, 'verified' ) && zuo_field( $zuo_t->ID, 'date_label' ); ?>
			<li class="zuo-timeline__item zuo-strand--<?php echo esc_attr( (string) zuo_field( $zuo_t->ID, 'strand' ) ); ?>">
				<p class="zuo-timeline__era"><?php echo esc_html( (string) zuo_field( $zuo_t->ID, 'era' ) ); ?></p>
				<p class="zuo-timeline__date"><?php echo $zuo_verified ? esc_html( (string) zuo_field( $zuo_t->ID, 'date_label' ) ) : esc_html__( 'Date to be confirmed', 'zuo-universe' ); ?></p>
				<h3 class="zuo-timeline__title"><?php echo esc_html( get_the_title( $zuo_t ) ); ?></h3>
				<p><?php echo esc_html( get_the_excerpt( $zuo_t ) ); ?></p>
			</li>
		<?php endforeach; ?>
	</ol>
	<?php zuo_island_close(); ?>
</section>
