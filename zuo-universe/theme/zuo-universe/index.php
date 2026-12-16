<?php
/**
 * Fallback template: blog index, archives, search.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
get_header();
?>
<main id="main" class="zuo-main">
	<section class="zuo-envhero zuo-envhero--compact">
		<div class="zuo-wrap">
			<h1 class="zuo-display zuo-display--m">
				<?php
				if ( is_search() ) {
					/* translators: %s: search query */
					printf( esc_html__( 'Search: %s', 'zuo-universe' ), esc_html( get_search_query() ) );
				} elseif ( is_archive() ) {
					echo esc_html( wp_strip_all_tags( get_the_archive_title() ) );
				} else {
					esc_html_e( 'Journal', 'zuo-universe' );
				}
				?>
			</h1>
		</div>
	</section>
	<section class="zuo-section zuo-wrap">
		<?php if ( have_posts() ) : ?>
			<div class="zuo-grid zuo-grid--3">
				<?php
				while ( have_posts() ) :
					the_post();
					zuo_card( get_post() );
				endwhile;
				?>
			</div>
			<?php the_posts_pagination(); ?>
		<?php else : ?>
			<p><?php esc_html_e( 'Nothing here yet.', 'zuo-universe' ); ?></p>
		<?php endif; ?>
	</section>
</main>
<?php
get_footer();
