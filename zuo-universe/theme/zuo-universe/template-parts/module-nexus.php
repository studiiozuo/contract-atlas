<?php
/**
 * THE NEXUS — six portals. The ordered list is the accessible navigation;
 * the 3D scene mirrors it and follows keyboard focus.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_portals = array_filter( zuo_enabled_environments(), static fn( $e ) => $e['portal'] );
if ( ! $zuo_portals ) {
	return;
}
?>
<section id="nexus" class="zuo-nexus" aria-labelledby="zuo-nexus-title">
	<div class="zuo-wrap">
		<?php zuo_heading( __( 'Central navigation', 'zuo-universe' ), __( 'THE NEXUS', 'zuo-universe' ), 'h2', 'zuo-nexus-title' ); ?>
		<p class="zuo-muted zuo-nexus__hint"><?php esc_html_e( 'Select a portal to enter. Tap, click, or use Tab and Enter — no game controls required.', 'zuo-universe' ); ?></p>
	</div>
	<?php zuo_island_open( 'nexus', array(), 'zuo-nexus__stage' ); ?><?php zuo_island_close(); ?>
	<ol class="zuo-wrap zuo-portals">
		<?php foreach ( $zuo_portals as $zuo_p ) : ?>
			<li class="zuo-portal" data-reveal>
				<a class="zuo-portal__link" href="<?php echo esc_url( $zuo_p['url'] ); ?>" data-portal="<?php echo esc_attr( $zuo_p['key'] ); ?>">
					<span class="zuo-portal__index" aria-hidden="true"><?php echo esc_html( $zuo_p['index'] ); ?></span>
					<span class="zuo-portal__title"><?php echo esc_html( $zuo_p['title'] ); ?></span>
					<span class="zuo-portal__kicker"><?php echo esc_html( $zuo_p['kicker'] ); ?></span>
					<span class="zuo-portal__summary"><?php echo esc_html( $zuo_p['summary'] ); ?></span>
				</a>
			</li>
		<?php endforeach; ?>
	</ol>
</section>
