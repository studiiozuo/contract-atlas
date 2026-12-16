<?php
/**
 * The Engineering Laboratory.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_projects = zuo_items(
	'zuo_project',
	array(
		'meta_key'   => 'zuo_environment', // phpcs:ignore WordPress.DB.SlowDBQuery
		'meta_value' => 'lab', // phpcs:ignore WordPress.DB.SlowDBQuery
	)
);
?>
<?php zuo_render_module( 'agents' ); ?>

<section id="architecture" class="zuo-section zuo-wrap" aria-labelledby="zuo-arch-title">
	<?php zuo_heading( __( 'Contract Atlas', 'zuo-universe' ), __( 'Architecture', 'zuo-universe' ), 'h2', 'zuo-arch-title' ); ?>
	<?php zuo_part( 'diagram-contract-atlas' ); ?>
	<p class="zuo-muted zuo-small">
		<?php esc_html_e( 'Machine-readable workflow definitions (generated with Python):', 'zuo-universe' ); ?>
		<a class="zuo-link" href="<?php echo esc_url( ZUO_URI . '/data/workflows.json' ); ?>">workflows.json</a>
	</p>
</section>

<section id="systems" class="zuo-section zuo-wrap" aria-labelledby="zuo-systems-title">
	<?php zuo_heading( __( 'Projects', 'zuo-universe' ), __( 'Systems on the bench', 'zuo-universe' ), 'h2', 'zuo-systems-title' ); ?>
	<div class="zuo-systems">
		<?php foreach ( $zuo_projects as $zuo_p ) : ?>
			<article class="zuo-system" data-reveal>
				<header>
					<h3><a href="<?php echo esc_url( get_permalink( $zuo_p ) ); ?>"><?php echo esc_html( get_the_title( $zuo_p ) ); ?></a></h3>
					<?php echo zuo_status_badge( (string) zuo_field( $zuo_p->ID, 'status' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
				</header>
				<p><?php echo esc_html( (string) zuo_field( $zuo_p->ID, 'summary' ) ?: get_the_excerpt( $zuo_p ) ); ?></p>
				<?php $zuo_code = (string) zuo_field( $zuo_p->ID, 'code_sample' ); ?>
				<?php if ( $zuo_code ) : ?>
					<pre class="zuo-code" tabindex="0"><code><?php echo esc_html( $zuo_code ); ?></code></pre>
				<?php endif; ?>
				<?php echo zuo_material_notice( $zuo_p->ID ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
			</article>
		<?php endforeach; ?>
	</div>
</section>
