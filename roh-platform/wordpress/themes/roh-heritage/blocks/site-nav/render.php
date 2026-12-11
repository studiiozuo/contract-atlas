<?php
/**
 * Masthead + primary navigation.
 *
 * Progressive enhancement: without JS every submenu is reachable (CSS shows
 * submenus on hover/focus-within on desktop; the mobile panel lists everything).
 * assets/js/nav.js adds the hamburger toggle and disclosure buttons behaviour.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_youtube = roh_theme_url( 'youtube' );
$roh_cats    = array( array( __( 'All Collections', 'roh-heritage' ), roh_theme_url( 'shop' ) ) );
foreach ( roh_theme_product_categories() as $roh_slug => $roh_label ) {
	$roh_cats[] = array( $roh_label, roh_theme_url( 'product_cat', $roh_slug ) );
}
$roh_cart_count = roh_theme_cart_count();

$roh_items = array(
	array( 'label' => __( 'Home', 'roh-heritage' ), 'url' => home_url( '/' ) ),
	array( 'label' => __( 'Shop', 'roh-heritage' ), 'id' => 'shop', 'children' => $roh_cats ),
	array(
		'label'    => __( 'Expeditions', 'roh-heritage' ),
		'id'       => 'expeditions',
		'children' => array(
			array( __( 'World Expedition Map', 'roh-heritage' ), roh_theme_url( 'map' ) ),
			array( __( 'Active Expeditions', 'roh-heritage' ), roh_theme_url( 'expeditions', 'active' ) ),
			array( __( 'Upcoming Expeditions', 'roh-heritage' ), roh_theme_url( 'expeditions', 'upcoming' ) ),
			array( __( 'Completed Expeditions', 'roh-heritage' ), roh_theme_url( 'expeditions', 'completed' ) ),
		),
	),
	array(
		'label'    => __( 'Films', 'roh-heritage' ),
		'id'       => 'films',
		'children' => array(
			array( __( 'Documentary Series', 'roh-heritage' ), roh_theme_url( 'films' ) ),
			array( __( 'Trailers', 'roh-heritage' ), roh_theme_url( 'films', 'trailers' ) ),
			array( __( 'Behind the Scenes', 'roh-heritage' ), roh_theme_url( 'films', 'behind-the-scenes' ) ),
			'' !== $roh_youtube
				? array( __( 'YouTube Channel', 'roh-heritage' ), $roh_youtube, true )
				: array( __( 'YouTube Channel (link pending)', 'roh-heritage' ), roh_theme_url( 'films' ) . '#youtube-channel' ),
		),
	),
	array(
		'label'    => __( 'The Relic Archive', 'roh-heritage' ),
		'id'       => 'relics',
		'children' => array(
			array( __( 'Authentic Products', 'roh-heritage' ), roh_theme_url( 'relics' ) ),
			array( __( 'Artisan Profiles', 'roh-heritage' ), roh_theme_url( 'relics', 'artisans' ) ),
			array( __( 'Cultural Encyclopedia', 'roh-heritage' ), roh_theme_url( 'relics', 'encyclopedia' ) ),
			array( __( 'Provenance Records', 'roh-heritage' ), roh_theme_url( 'relics', 'provenance' ) ),
		),
	),
	array(
		'label'    => __( 'Community', 'roh-heritage' ),
		'id'       => 'community',
		'children' => array(
			array( __( 'Expedition Passport', 'roh-heritage' ), roh_theme_url( 'passport' ) ),
			array( __( 'My Milestones', 'roh-heritage' ), roh_theme_url( 'passport', 'milestones' ) ),
			array( __( 'Collector Profile', 'roh-heritage' ), roh_theme_url( 'passport', 'collector' ) ),
			array( __( 'Vote on Future Expeditions', 'roh-heritage' ), roh_theme_url( 'passport', 'vote' ) ),
		),
	),
	array( 'label' => __( 'Our Mission', 'roh-heritage' ), 'url' => roh_theme_url( 'mission' ) ),
	array( 'label' => __( 'Account', 'roh-heritage' ), 'url' => roh_theme_url( 'account' ), 'utility' => true ),
	array(
		'label'   => $roh_cart_count > 0
			/* translators: %d: items in cart */
			? sprintf( __( 'Cart (%d)', 'roh-heritage' ), $roh_cart_count )
			: __( 'Cart', 'roh-heritage' ),
		'url'     => roh_theme_url( 'cart' ),
		'utility' => true,
	),
);
$roh_items = apply_filters( 'roh_theme_nav_items', $roh_items );

$roh_request = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_parse_url( esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ), PHP_URL_PATH ) : '/';
$roh_is_current = static function ( string $url ) use ( $roh_request ): bool {
	$path = (string) wp_parse_url( $url, PHP_URL_PATH );
	$q    = (string) wp_parse_url( $url, PHP_URL_QUERY );
	return '' === $q && false === strpos( $url, '#' ) && untrailingslashit( $path ) === untrailingslashit( $roh_request );
};
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-masthead' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<a class="roh-skip-link" href="#roh-main"><?php esc_html_e( 'Skip to content', 'roh-heritage' ); ?></a>
	<div class="roh-masthead__bar">
		<a class="roh-logo" href="<?php echo esc_url( home_url( '/' ) ); ?>" rel="home">
			<span class="roh-logo__mark" aria-hidden="true">ROH</span>
			<span class="roh-logo__name"><?php esc_html_e( 'Relics of Humanity', 'roh-heritage' ); ?></span>
		</a>
		<button class="roh-nav-toggle" type="button" aria-expanded="false" aria-controls="roh-primary-nav" data-label-open="<?php esc_attr_e( 'Menu', 'roh-heritage' ); ?>" data-label-close="<?php esc_attr_e( 'Close', 'roh-heritage' ); ?>" hidden>
			<span class="roh-nav-toggle__bars" aria-hidden="true"></span>
			<span class="roh-nav-toggle__text"><?php esc_html_e( 'Menu', 'roh-heritage' ); ?></span>
		</button>
		<nav id="roh-primary-nav" class="roh-nav" aria-label="<?php esc_attr_e( 'Primary', 'roh-heritage' ); ?>" data-roh-nav>
			<ul class="roh-nav__list">
				<?php foreach ( $roh_items as $roh_item ) : ?>
					<?php
					$roh_has_sub = ! empty( $roh_item['children'] );
					$roh_classes = 'roh-nav__item' . ( $roh_has_sub ? ' has-sub' : '' ) . ( ! empty( $roh_item['utility'] ) ? ' is-utility' : '' );
					$roh_sub_id  = 'roh-sub-' . sanitize_html_class( (string) ( $roh_item['id'] ?? sanitize_title( $roh_item['label'] ) ) );
					?>
					<li class="<?php echo esc_attr( $roh_classes ); ?>">
						<?php if ( $roh_has_sub ) : ?>
							<button class="roh-nav__link roh-nav__disclosure" type="button" aria-expanded="false" aria-controls="<?php echo esc_attr( $roh_sub_id ); ?>">
								<?php echo esc_html( $roh_item['label'] ); ?><span class="roh-nav__caret" aria-hidden="true"></span>
							</button>
							<ul class="roh-nav__sub" id="<?php echo esc_attr( $roh_sub_id ); ?>">
								<?php foreach ( $roh_item['children'] as $roh_child ) : ?>
									<li>
										<a class="roh-nav__sublink" href="<?php echo esc_url( $roh_child[1] ); ?>"<?php echo ! empty( $roh_child[2] ) ? ' rel="noopener" target="_blank"' : ''; ?><?php echo $roh_is_current( $roh_child[1] ) ? ' aria-current="page"' : ''; ?>>
											<?php echo esc_html( $roh_child[0] ); ?>
											<?php if ( ! empty( $roh_child[2] ) ) : ?>
												<span class="screen-reader-text"><?php esc_html_e( '(opens in a new tab)', 'roh-heritage' ); ?></span>
											<?php endif; ?>
										</a>
									</li>
								<?php endforeach; ?>
							</ul>
						<?php else : ?>
							<a class="roh-nav__link" href="<?php echo esc_url( $roh_item['url'] ); ?>"<?php echo $roh_is_current( $roh_item['url'] ) ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $roh_item['label'] ); ?></a>
						<?php endif; ?>
					</li>
				<?php endforeach; ?>
			</ul>
		</nav>
	</div>
</div>
