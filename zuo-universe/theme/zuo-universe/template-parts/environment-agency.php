<?php
/**
 * The PixelSpun Agency.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_projects = zuo_items(
	'zuo_project',
	array(
		'meta_key'   => 'zuo_environment', // phpcs:ignore WordPress.DB.SlowDBQuery
		'meta_value' => 'agency', // phpcs:ignore WordPress.DB.SlowDBQuery
	)
);
$zuo_services = array(
	array( __( 'Custom WordPress development', 'zuo-universe' ), __( 'Hand-built themes and plugins. No page-builder lock-in, fast by default.', 'zuo-universe' ) ),
	array( __( 'Immersive 3D websites', 'zuo-universe' ), __( 'WebGL experiences that degrade gracefully and still rank — like this one.', 'zuo-universe' ) ),
	array( __( 'AI-powered lead generation', 'zuo-universe' ), __( 'Agents that research, qualify and draft — a human approves every send.', 'zuo-universe' ) ),
	array( __( 'Business automation', 'zuo-universe' ), __( 'Repeatable operations handed to reliable, observable workflows.', 'zuo-universe' ) ),
	array( __( 'Digital marketing systems', 'zuo-universe' ), __( 'Content pipelines, analytics and distribution that compound.', 'zuo-universe' ) ),
	array( __( 'E-commerce development', 'zuo-universe' ), __( 'Stores built for real catalogues, real fulfilment and real margins.', 'zuo-universe' ) ),
	array( __( 'Creative branding', 'zuo-universe' ), __( 'Identity systems with the craft of fashion and the rigour of engineering.', 'zuo-universe' ) ),
);
$zuo_devices = array_values(
	array_map(
		static fn( $p ) => array(
			'title'   => get_the_title( $p ),
			'url'     => (string) zuo_field( $p->ID, 'external_url' ),
			'preview' => (string) zuo_field( $p->ID, 'preview_url' ),
			'image'   => zuo_image( (int) get_post_thumbnail_id( $p ), 'zuo-wide' ),
			'stack'   => (string) zuo_field( $p->ID, 'stack' ),
		),
		$zuo_projects
	)
);
?>
<section id="showcase" class="zuo-section" aria-labelledby="zuo-showcase-title">
	<div class="zuo-wrap"><?php zuo_heading( __( 'Exhibition', 'zuo-universe' ), __( 'Work on display', 'zuo-universe' ), 'h2', 'zuo-showcase-title' ); ?></div>
	<?php zuo_island_open( 'devices', array( 'items' => $zuo_devices ), 'zuo-devices' ); ?><?php zuo_island_close(); ?>
	<div class="zuo-wrap zuo-cases">
		<?php foreach ( $zuo_projects as $zuo_p ) : ?>
			<article class="zuo-casecard" data-reveal>
				<h3><a href="<?php echo esc_url( get_permalink( $zuo_p ) ); ?>"><?php echo esc_html( get_the_title( $zuo_p ) ); ?></a> <?php echo zuo_status_badge( (string) zuo_field( $zuo_p->ID, 'status' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?></h3>
				<?php
				zuo_print_fields(
					$zuo_p->ID,
					array(
						'problem'  => __( 'Business problem', 'zuo-universe' ),
						'solution' => __( 'Implemented solution', 'zuo-universe' ),
						'stack'    => __( 'Technical stack', 'zuo-universe' ),
						'results'  => __( 'Measurable results', 'zuo-universe' ),
					)
				);
				$zuo_url = (string) zuo_field( $zuo_p->ID, 'external_url' );
				if ( $zuo_url ) {
					printf( '<p><a class="zuo-link" href="%1$s" rel="noopener">%2$s ↗</a></p>', esc_url( $zuo_url ), esc_html__( 'Visit live site', 'zuo-universe' ) );
				}
				?>
			</article>
		<?php endforeach; ?>
	</div>
</section>

<section id="services" class="zuo-section zuo-wrap" aria-labelledby="zuo-services-title">
	<?php zuo_heading( __( 'PixelSpun', 'zuo-universe' ), __( 'Capabilities', 'zuo-universe' ), 'h2', 'zuo-services-title' ); ?>
	<ul class="zuo-grid zuo-grid--3 zuo-services">
		<?php foreach ( $zuo_services as $zuo_i => $zuo_s ) : ?>
			<li class="zuo-panel" data-reveal><p class="zuo-panel__num"><?php echo esc_html( sprintf( '%02d', $zuo_i + 1 ) ); ?></p><h3><?php echo esc_html( $zuo_s[0] ); ?></h3><p><?php echo esc_html( $zuo_s[1] ); ?></p></li>
		<?php endforeach; ?>
	</ul>
</section>

<section id="build" class="zuo-section zuo-cta" aria-labelledby="zuo-build-title">
	<div class="zuo-wrap">
		<h2 id="zuo-build-title" class="zuo-display"><?php esc_html_e( 'Let’s Build Your Next Digital Business.', 'zuo-universe' ); ?></h2>
		<?php zuo_inquiry_form( 'website', 'agency' ); ?>
	</div>
</section>
