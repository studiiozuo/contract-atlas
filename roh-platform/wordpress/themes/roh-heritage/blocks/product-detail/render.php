<?php
/**
 * Product detail. WooCommerce active: WooCommerce's single-product template via
 * the woocommerce/legacy-template block. Otherwise the draft product record.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

if ( class_exists( 'WooCommerce' ) && function_exists( 'is_product' ) && is_product() ) {
	echo '<div ' . roh_theme_wrapper_attrs( array( 'class' => 'roh-product-woo' ) ) . '>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo do_blocks( '<!-- wp:woocommerce/legacy-template {"template":"single-product"} /-->' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo '</div>';
	return;
}

$roh_route = roh_theme_route();
$roh_p     = null;
foreach ( roh_theme_fixture_products() as $roh_c ) {
	if ( $roh_c['slug'] === ( $roh_route['product'] ?? '' ) ) {
		$roh_p = $roh_c;
	}
}
if ( ! $roh_p ) {
	return;
}
$roh_e    = roh_theme_expedition( (string) $roh_p['expedition_id'] );
$roh_cats = roh_theme_product_categories();
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-product' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-product__media">
		<?php echo $roh_e ? roh_theme_garment_figure( $roh_e, roh_theme_category_garments( (string) $roh_p['category'] ), $roh_cats[ $roh_p['category'] ] ?? '', true ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
	<div class="roh-product__summary">
		<?php if ( $roh_e ) : ?>
			<p class="roh-eyebrow"><a href="<?php echo esc_url( $roh_e['url'] ); ?>"><?php echo esc_html( sprintf( /* translators: 1: number 2: title */ __( 'Collection %1$s · %2$s', 'roh-heritage' ), $roh_e['number'], $roh_e['title'] ) ); ?></a></p>
		<?php endif; ?>
		<h1 class="roh-product__title"><?php echo esc_html( $roh_p['name'] ); ?></h1>
		<p class="roh-product__price"><?php echo esc_html( sprintf( /* translators: %s: price */ __( 'Planned price %s', 'roh-heritage' ), roh_theme_money( (int) $roh_p['regular_price'], (string) $roh_p['currency'] ) ) ); ?></p>
		<?php echo roh_theme_badge( __( 'Draft — not for sale', 'roh-heritage' ), 'draft' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<?php if ( ! empty( $roh_p['bundle_components'] ) ) : ?>
			<p class="roh-product__bundle"><?php echo esc_html( sprintf( /* translators: %s: components */ __( 'Includes: %s', 'roh-heritage' ), implode( ' + ', array_map( 'strval', (array) $roh_p['bundle_components'] ) ) ) ); ?></p>
		<?php endif; ?>
		<fieldset class="roh-sizes" disabled>
			<legend class="roh-field__label"><?php esc_html_e( 'Sizes (available once the store opens)', 'roh-heritage' ); ?></legend>
			<?php foreach ( (array) $roh_p['sizes'] as $roh_size ) : ?>
				<span class="roh-sizes__s"><?php echo esc_html( (string) $roh_size ); ?></span>
			<?php endforeach; ?>
		</fieldset>
		<p class="roh-store-closed__k"><?php esc_html_e( 'Not yet available to purchase', 'roh-heritage' ); ?></p>
		<p class="roh-product__note"><?php esc_html_e( 'This product is a draft. Images are renders from the founding design board; blank shade, print layout and costs are pending sample approval.', 'roh-heritage' ); ?></p>
		<dl class="roh-facts">
			<div><dt><?php esc_html_e( 'SKU', 'roh-heritage' ); ?></dt><dd><?php echo esc_html( (string) $roh_p['parent_sku'] ); ?></dd></div>
			<div><dt><?php esc_html_e( 'Category', 'roh-heritage' ); ?></dt><dd><a href="<?php echo esc_url( roh_theme_url( 'product_cat', (string) $roh_p['category'] ) ); ?>"><?php echo esc_html( $roh_cats[ $roh_p['category'] ] ?? (string) $roh_p['category'] ); ?></a></dd></div>
		</dl>
	</div>
</div>
