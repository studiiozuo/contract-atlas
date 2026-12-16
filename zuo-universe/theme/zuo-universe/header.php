<?php
/**
 * Site header.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
?><!doctype html>
<html <?php language_attributes(); ?> class="no-js">
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="zuo-skip" href="#main"><?php esc_html_e( 'Skip to content', 'zuo-universe' ); ?></a>
<header class="zuo-header" role="banner">
	<div class="zuo-header__inner">
		<a class="zuo-brand" href="<?php echo esc_url( home_url( '/' ) ); ?>" rel="home" aria-label="<?php echo esc_attr( zuo_opt( 'name' ) . ' — ' . __( 'home', 'zuo-universe' ) ); ?>">
			<?php zuo_part( 'monogram' ); ?>
			<span class="zuo-brand__name"><?php echo esc_html( zuo_opt( 'name' ) ); ?></span>
		</a>
		<nav class="zuo-nav" aria-label="<?php esc_attr_e( 'Primary', 'zuo-universe' ); ?>">
			<div class="zuo-nav__desktop"><?php zuo_primary_nav(); ?></div>
			<details class="zuo-nav__drawer">
				<summary class="zuo-nav__toggle"><span class="zuo-nav__toggle-label"><?php esc_html_e( 'Menu', 'zuo-universe' ); ?></span><span class="zuo-nav__bars" aria-hidden="true"></span></summary>
				<?php zuo_primary_nav(); ?>
			</details>
		</nav>
		<div class="zuo-header__tools">
			<?php zuo_island_open( 'controls', array(), 'zuo-controls' ); ?><?php zuo_island_close(); ?>
			<?php if ( zuo_section_enabled( 'nextbuild' ) ) : ?>
				<a class="zuo-btn zuo-btn--small" href="<?php echo esc_url( home_url( '/next-build/' ) ); ?>"><?php esc_html_e( 'Work with me', 'zuo-universe' ); ?></a>
			<?php endif; ?>
		</div>
	</div>
</header>
