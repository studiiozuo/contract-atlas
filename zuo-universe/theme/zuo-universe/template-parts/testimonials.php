<?php
/**
 * Testimonials — only verified, permissioned ones are shown.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_items = array_filter( zuo_items( 'zuo_testimonial' ), static fn( $t ) => (int) zuo_field( $t->ID, 'verified' ) );
if ( ! $zuo_items ) {
	return;
}
?>
<section class="zuo-section zuo-wrap" aria-labelledby="zuo-testimonials-title">
	<?php zuo_heading( __( 'In their words', 'zuo-universe' ), __( 'Testimonials', 'zuo-universe' ), 'h2', 'zuo-testimonials-title' ); ?>
	<div class="zuo-grid zuo-grid--2">
		<?php foreach ( $zuo_items as $zuo_t ) : ?>
			<figure class="zuo-quote" data-reveal>
				<blockquote><?php echo wp_kses_post( wpautop( $zuo_t->post_content ) ); ?></blockquote>
				<figcaption><strong><?php echo esc_html( (string) zuo_field( $zuo_t->ID, 'author' ) ); ?></strong> <span class="zuo-muted"><?php echo esc_html( (string) zuo_field( $zuo_t->ID, 'author_role' ) ); ?></span></figcaption>
			</figure>
		<?php endforeach; ?>
	</div>
</section>
