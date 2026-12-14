<?php
/**
 * Shop / product category archive. Cards are rendered by app.js from
 * window.BC_WP; the list below is the crawlable, no-JS fallback.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'parts/main', 'shop' );
$bc_rows = bc_catalog_rows();
if ( $bc_rows ) :
	?>
	<noscript><div class="wrap py-10"><ul class="grid gap-2">
	<?php foreach ( $bc_rows as $bc_row ) : ?>
		<li><a href="<?php echo esc_url( $bc_row['url'] ); ?>"><?php echo esc_html( $bc_row['name'] ); ?></a> — $<?php echo esc_html( number_format_i18n( $bc_row['price'] ) ); ?> (<?php echo esc_html( $bc_row['availability'] ); ?>)</li>
	<?php endforeach; ?>
	</ul></div></noscript>
	<?php
endif;
get_footer();
