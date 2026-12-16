<?php
/**
 * Site footer.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_s = zuo_settings();
?>
<footer class="zuo-footer" role="contentinfo">
	<div class="zuo-wrap zuo-footer__grid">
		<div>
			<p class="zuo-footer__mark"><?php echo esc_html( mb_strtoupper( $zuo_s['tagline'] ) ); ?></p>
			<p class="zuo-muted"><?php echo esc_html( $zuo_s['statement'] ); ?></p>
		</div>
		<nav aria-label="<?php esc_attr_e( 'Environments', 'zuo-universe' ); ?>">
			<p class="zuo-kicker"><?php esc_html_e( 'Explore', 'zuo-universe' ); ?></p>
			<ul class="zuo-footer__list">
				<?php foreach ( zuo_enabled_environments() as $zuo_env ) : ?>
					<li><a href="<?php echo esc_url( $zuo_env['url'] ); ?>"><?php echo esc_html( $zuo_env['title'] ); ?></a></li>
				<?php endforeach; ?>
			</ul>
		</nav>
		<div>
			<p class="zuo-kicker"><?php esc_html_e( 'Contact', 'zuo-universe' ); ?></p>
			<ul class="zuo-footer__list">
				<?php if ( zuo_section_enabled( 'nextbuild' ) ) : ?>
					<li><a href="<?php echo esc_url( home_url( '/next-build/?path=hire#inquiry' ) ); ?>"><?php esc_html_e( 'Employers', 'zuo-universe' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/next-build/?path=partnership#inquiry' ) ); ?>"><?php esc_html_e( 'Investors & partners', 'zuo-universe' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/next-build/?path=animation#inquiry' ) ); ?>"><?php esc_html_e( 'Collaborators', 'zuo-universe' ); ?></a></li>
					<li><a href="<?php echo esc_url( home_url( '/next-build/?path=ai-system#inquiry' ) ); ?>"><?php esc_html_e( 'Customers', 'zuo-universe' ); ?></a></li>
				<?php endif; ?>
				<?php if ( $zuo_s['contact_email'] ) : ?>
					<li><a href="mailto:<?php echo esc_attr( antispambot( $zuo_s['contact_email'] ) ); ?>"><?php echo esc_html( antispambot( $zuo_s['contact_email'] ) ); ?></a></li>
				<?php endif; ?>
				<?php foreach ( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $zuo_s['social_links'] ) ) ) as $zuo_link ) : ?>
					<li><a href="<?php echo esc_url( $zuo_link ); ?>" rel="me noopener"><?php echo esc_html( preg_replace( '#^https?://(www\.)?#', '', untrailingslashit( $zuo_link ) ) ); ?></a></li>
				<?php endforeach; ?>
			</ul>
		</div>
	</div>
	<div class="zuo-wrap zuo-footer__base">
		<p>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $zuo_s['name'] ); ?>. <?php esc_html_e( 'Third-party names and franchises belong to their owners.', 'zuo-universe' ); ?></p>
		<?php if ( get_privacy_policy_url() ) : ?>
			<p><a href="<?php echo esc_url( get_privacy_policy_url() ); ?>"><?php esc_html_e( 'Privacy', 'zuo-universe' ); ?></a></p>
		<?php endif; ?>
	</div>
</footer>
<?php if ( zuo_frontend_available() ) : ?>
<script type="application/json" id="zuo-data"><?php echo wp_json_encode( zuo_universe_payload(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES ); ?></script>
<?php endif; ?>
<?php wp_footer(); ?>
</body>
</html>
