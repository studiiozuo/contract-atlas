<?php
/**
 * Generic page (policies, about, cart/checkout shortcodes).
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;
get_header();
?>
<main id="main" class="wrap py-12 sm:py-16">
	<?php
	while ( have_posts() ) :
		the_post();
		?>
		<article <?php post_class( 'max-w-3xl' ); ?>>
			<h1 class="display display-md mb-8"><?php the_title(); ?></h1>
			<div class="bc-prose"><?php the_content(); ?></div>
		</article>
	<?php endwhile; ?>
</main>
<?php
get_footer();
