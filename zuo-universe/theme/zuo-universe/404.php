<?php
/**
 * Not found.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
get_header();
?>
<main id="main" class="zuo-main">
	<section class="zuo-envhero zuo-envhero--compact">
		<div class="zuo-wrap">
			<p class="zuo-kicker">404</p>
			<h1 class="zuo-display zuo-display--m"><?php esc_html_e( 'This sector of the universe is empty', 'zuo-universe' ); ?></h1>
			<p><a class="zuo-btn" href="<?php echo esc_url( home_url( '/#nexus' ) ); ?>"><?php esc_html_e( 'Return to the Nexus', 'zuo-universe' ); ?></a></p>
		</div>
	</section>
</main>
<?php
get_footer();
