<?php
/**
 * Printable résumé from confirmed information only.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_s = zuo_settings();
?>
<section class="zuo-section zuo-wrap zuo-resume" aria-label="<?php esc_attr_e( 'Résumé', 'zuo-universe' ); ?>">
	<p class="zuo-noprint"><button class="zuo-btn zuo-btn--small" type="button" data-print><?php esc_html_e( 'Download as PDF', 'zuo-universe' ); ?></button> <span class="zuo-muted zuo-small"><?php esc_html_e( 'Uses your browser’s “Save as PDF”.', 'zuo-universe' ); ?></span></p>
	<article class="zuo-resume__doc">
		<header>
			<h2><?php echo esc_html( $zuo_s['name'] ); ?></h2>
			<p><?php echo esc_html( $zuo_s['title'] ); ?></p>
			<p class="zuo-muted"><?php echo esc_html( $zuo_s['statement'] ); ?></p>
		</header>
		<h3><?php esc_html_e( 'Education', 'zuo-universe' ); ?></h3>
		<p><?php echo esc_html( $zuo_s['education'] ); ?></p>
		<h3><?php esc_html_e( 'Ventures', 'zuo-universe' ); ?></h3>
		<ul>
			<?php foreach ( zuo_items( 'zuo_venture' ) as $zuo_v ) : ?>
				<li><strong><?php echo esc_html( get_the_title( $zuo_v ) ); ?></strong> — <?php echo esc_html( (string) zuo_field( $zuo_v->ID, 'tagline' ) ); ?></li>
			<?php endforeach; ?>
		</ul>
		<h3><?php esc_html_e( 'Roles & disciplines', 'zuo-universe' ); ?></h3>
		<ul>
			<?php foreach ( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $zuo_s['secondary_titles'] ) ) ) as $zuo_t ) : ?>
				<li><?php echo esc_html( $zuo_t ); ?></li>
			<?php endforeach; ?>
		</ul>
		<h3><?php esc_html_e( 'Experience', 'zuo-universe' ); ?></h3>
		<ul>
			<?php foreach ( zuo_items( 'zuo_timeline' ) as $zuo_t ) : ?>
				<li><?php echo esc_html( get_the_title( $zuo_t ) ); ?><?php echo (int) zuo_field( $zuo_t->ID, 'verified' ) && zuo_field( $zuo_t->ID, 'date_label' ) ? ' — ' . esc_html( (string) zuo_field( $zuo_t->ID, 'date_label' ) ) : ''; ?></li>
			<?php endforeach; ?>
		</ul>
		<p class="zuo-muted zuo-small"><?php esc_html_e( 'Dates and employers appear here only once confirmed by the founder.', 'zuo-universe' ); ?></p>
	</article>
</section>
