<?php
/**
 * Pages (privacy policy etc.). Also works with Elementor full-width layouts.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
get_header();
while ( have_posts() ) :
	the_post();
	?>
	<main id="main" class="zuo-main">
		<article <?php post_class( 'zuo-wrap zuo-article' ); ?>>
			<header class="zuo-article__head"><h1 class="zuo-display zuo-display--m"><?php the_title(); ?></h1></header>
			<div class="zuo-prose"><?php the_content(); ?></div>
		</article>
	</main>
	<?php
endwhile;
get_footer();
