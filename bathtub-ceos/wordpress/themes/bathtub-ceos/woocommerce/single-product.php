<?php
/**
 * Single product. Name, tagline and price are server-rendered; the gallery,
 * selectors and size guide are hydrated by pages.js from window.BC_WP.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;
get_header();
while ( have_posts() ) :
	the_post();
	$bc_product = wc_get_product( get_the_ID() );
	if ( ! $bc_product ) {
		continue;
	}
	$bc_product_id      = (string) ( $bc_product->get_meta( '_bc_id' ) ? $bc_product->get_meta( '_bc_id' ) : $bc_product->get_slug() );
	$bc_product_name    = $bc_product->get_name();
	$bc_product_tagline = wp_strip_all_tags( $bc_product->get_short_description() );
	$bc_product_price   = wc_price( (float) $bc_product->get_price(), array( 'decimals' => 0 ) );
	include locate_template( 'parts/main-product.php' );

	// Structured data only once a product is live. No Offer until ordering is open.
	if ( 'publish' === $bc_product->get_status() ) {
		$bc_ld = array(
			'@context'    => 'https://schema.org',
			'@type'       => 'Product',
			'name'        => $bc_product_name,
			'description' => $bc_product_tagline,
			'sku'         => $bc_product->get_sku(),
			'brand'       => array( '@type' => 'Brand', 'name' => 'BATHTUB CEOs' ),
			'url'         => get_permalink(),
		);
		$bc_img = wp_get_attachment_image_url( $bc_product->get_image_id(), 'large' );
		if ( $bc_img ) {
			$bc_ld['image'] = $bc_img;
		}
		if ( function_exists( 'bc_core_ordering_enabled' ) && bc_core_ordering_enabled() && $bc_product->is_purchasable() ) {
			$bc_ld['offers'] = array(
				'@type'         => 'Offer',
				'price'         => (string) $bc_product->get_price(),
				'priceCurrency' => get_woocommerce_currency(),
				'url'           => get_permalink(),
			);
		}
		echo '<script type="application/ld+json">' . wp_json_encode( $bc_ld ) . '</script>';
	}
endwhile;
get_footer();
