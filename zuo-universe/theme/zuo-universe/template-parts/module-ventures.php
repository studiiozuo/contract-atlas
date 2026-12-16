<?php
/**
 * Venture District: 3D city + full server-rendered venture dossiers.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_ventures = zuo_items( 'zuo_venture' );
?>
<section id="district" class="zuo-section" aria-labelledby="zuo-district-title">
	<div class="zuo-wrap">
		<?php zuo_heading( __( 'Select a building', 'zuo-universe' ), __( 'The district', 'zuo-universe' ), 'h2', 'zuo-district-title' ); ?>
		<p class="zuo-muted"><?php esc_html_e( 'Status and revenue models are stated as they are today. No traction, funding or partnerships are claimed that have not happened.', 'zuo-universe' ); ?></p>
	</div>
	<?php zuo_island_open( 'ventures', array(), 'zuo-district__stage' ); ?><?php zuo_island_close(); ?>
	<div class="zuo-wrap zuo-dossiers">
		<?php foreach ( $zuo_ventures as $zuo_v ) : ?>
			<article class="zuo-dossier" id="venture-<?php echo esc_attr( $zuo_v->post_name ); ?>" data-reveal>
				<p class="zuo-kicker"><?php echo esc_html( (string) zuo_field( $zuo_v->ID, 'tagline' ) ); ?></p>
				<h3 class="zuo-dossier__title"><a href="<?php echo esc_url( get_permalink( $zuo_v ) ); ?>"><?php echo esc_html( get_the_title( $zuo_v ) ); ?></a></h3>
				<p><?php echo esc_html( get_the_excerpt( $zuo_v ) ); ?></p>
				<?php
				zuo_print_fields(
					$zuo_v->ID,
					array(
						'problem'        => __( 'Problem addressed', 'zuo-universe' ),
						'customers'      => __( 'Target customers', 'zuo-universe' ),
						'product'        => __( 'Product or service', 'zuo-universe' ),
						'dev_status'     => __( 'Development status', 'zuo-universe' ),
						'revenue_model'  => __( 'Revenue model', 'zuo-universe' ),
						'infrastructure' => __( 'Technology infrastructure', 'zuo-universe' ),
					)
				);
				$zuo_url = (string) zuo_field( $zuo_v->ID, 'url' );
				if ( $zuo_url ) {
					printf( '<p><a class="zuo-link" href="%1$s" rel="noopener">%2$s ↗</a></p>', esc_url( $zuo_url ), esc_html( preg_replace( '#^https?://#', '', untrailingslashit( $zuo_url ) ) ) );
				}
				echo zuo_material_notice( $zuo_v->ID ); // phpcs:ignore WordPress.Security.EscapeOutput
				?>
			</article>
		<?php endforeach; ?>
	</div>
</section>
