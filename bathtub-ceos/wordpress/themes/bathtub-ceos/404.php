<?php
/**
 * Not found.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;
get_header();
?>
<main id="main" class="wrap py-24 text-center">
	<p class="kicker mb-4">404 · <?php esc_html_e( 'Wrong tub', 'bathtub-ceos' ); ?></p>
	<h1 class="display display-md"><?php esc_html_e( 'This page went fully remote.', 'bathtub-ceos' ); ?></h1>
	<a class="btn btn-lime mt-8" href="<?php echo esc_url( bc_url( 'shop' ) ); ?>"><?php esc_html_e( 'Back to the shop', 'bathtub-ceos' ); ?></a>
</main>
<?php
get_footer();
