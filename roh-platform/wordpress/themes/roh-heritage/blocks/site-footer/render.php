<?php
/**
 * Footer: slogans, sitemap and trust/policy links. Policy pages are linked only
 * when they exist and are published; otherwise listed as "in preparation".
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_page_link = static function ( string $path ): string {
	$page = get_page_by_path( $path );
	return ( $page instanceof WP_Post && 'publish' === $page->post_status ) ? (string) get_permalink( $page ) : '';
};
$roh_privacy = get_privacy_policy_url();
$roh_policies = array(
	array( __( 'Privacy policy', 'roh-heritage' ), '' !== $roh_privacy ? $roh_privacy : $roh_page_link( 'privacy-policy' ) ),
	array( __( 'Terms of sale', 'roh-heritage' ), $roh_page_link( 'terms' ) ),
	array( __( 'Shipping & refunds', 'roh-heritage' ), $roh_page_link( 'shipping' ) ),
	array( __( 'Contact', 'roh-heritage' ), $roh_page_link( 'contact' ) ),
);
$roh_trust = array(
	array( __( 'Funding transparency', 'roh-heritage' ), roh_theme_url( 'mission' ) . '#funding' ),
	array( __( 'Honesty labels explained', 'roh-heritage' ), roh_theme_url( 'mission' ) . '#honesty' ),
	array( __( 'Provenance records', 'roh-heritage' ), roh_theme_url( 'relics', 'provenance' ) ),
	array( __( 'Expedition ledger', 'roh-heritage' ), home_url( '/#roh-tracker-title' ) ),
);
$roh_explore = array(
	array( __( 'Shop all collections', 'roh-heritage' ), roh_theme_url( 'shop' ) ),
	array( __( 'World expedition map', 'roh-heritage' ), roh_theme_url( 'map' ) ),
	array( __( 'Documentary series', 'roh-heritage' ), roh_theme_url( 'films' ) ),
	array( __( 'The relic archive', 'roh-heritage' ), roh_theme_url( 'relics' ) ),
	array( __( 'Expedition passport', 'roh-heritage' ), roh_theme_url( 'passport' ) ),
);
$roh_cols = array(
	'explore'  => array( __( 'Explore', 'roh-heritage' ), $roh_explore ),
	'trust'    => array( __( 'Trust', 'roh-heritage' ), $roh_trust ),
	'policies' => array( __( 'Policies', 'roh-heritage' ), $roh_policies ),
);
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-footer' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner">
		<p class="roh-footer__slogan"><?php esc_html_e( 'Not just clothing. Living history.', 'roh-heritage' ); ?></p>
		<div class="roh-footer__grid">
			<div class="roh-footer__brand">
				<p class="roh-logo__mark">ROH</p>
				<p><?php esc_html_e( 'Relics of Humanity — heritage streetwear funding documentary expeditions and artisan commerce.', 'roh-heritage' ); ?></p>
				<p class="roh-hand"><?php esc_html_e( 'The world is our archive.', 'roh-heritage' ); ?></p>
			</div>
			<?php foreach ( $roh_cols as $roh_key => $roh_col ) : ?>
				<nav class="roh-footer__col" aria-label="<?php echo esc_attr( $roh_col[0] ); ?>">
					<h2 class="roh-footer__h"><?php echo esc_html( $roh_col[0] ); ?></h2>
					<ul>
						<?php foreach ( $roh_col[1] as $roh_l ) : ?>
							<li>
								<?php if ( '' !== $roh_l[1] ) : ?>
									<a href="<?php echo esc_url( $roh_l[1] ); ?>"><?php echo esc_html( $roh_l[0] ); ?></a>
								<?php else : ?>
									<span class="roh-footer__pending"><?php echo esc_html( $roh_l[0] ); ?> <small><?php esc_html_e( '(in preparation)', 'roh-heritage' ); ?></small></span>
								<?php endif; ?>
							</li>
						<?php endforeach; ?>
					</ul>
				</nav>
			<?php endforeach; ?>
		</div>
		<div class="roh-footer__base">
			<p><?php echo esc_html( sprintf( /* translators: %s: year */ __( '© %s ROH — Relics of Humanity.', 'roh-heritage' ), wp_date( 'Y' ) ) ); ?> <?php esc_html_e( 'Map data: Natural Earth (public domain). Fonts: Fraunces, Oswald, Inter, Caveat (SIL OFL 1.1).', 'roh-heritage' ); ?></p>
			<?php echo roh_theme_demo_label( roh_theme_is_demo() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</div>
	</div>
</div>
