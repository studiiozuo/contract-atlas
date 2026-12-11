<?php
/**
 * Shop catalog.
 *
 * WooCommerce active: unfiltered archives render WooCommerce's own catalog
 * (woocommerce/legacy-template block); collection/expedition filters use
 * wc_get_products() by _roh_expedition_id meta.
 * WooCommerce absent: renders the draft catalog from seed data — clearly
 * marked as not for sale.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_route      = roh_theme_route();
$roh_category   = (string) ( $attributes['category'] ?? '' );
$roh_expedition = roh_theme_current_expedition_id( (string) ( $attributes['expeditionId'] ?? '' ) );
if ( '' === $roh_category && ! empty( $roh_route['product_cat'] ) ) {
	$roh_category = (string) $roh_route['product_cat'];
}
$roh_collection = isset( $_GET['collection'] ) ? sanitize_title( wp_unslash( $_GET['collection'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
if ( '' === $roh_expedition && '' !== $roh_collection ) {
	$roh_ce         = roh_theme_expedition_by_slug( $roh_collection );
	$roh_expedition = $roh_ce ? $roh_ce['id'] : '';
}
$roh_heading = (string) ( $attributes['heading'] ?? '' );
$roh_woo     = class_exists( 'WooCommerce' ) && function_exists( 'wc_get_products' );
$roh_cats    = roh_theme_product_categories();
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-shop' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php if ( '' !== $roh_heading ) : ?>
		<?php echo roh_theme_section_head( __( 'The collection', 'roh-heritage' ), $roh_heading, 'h2' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<?php endif; ?>

	<?php if ( empty( $attributes['expeditionId'] ) && ! is_singular( 'roh_expedition' ) && empty( $roh_route['expedition_id'] ) ) : ?>
		<nav class="roh-tabs" aria-label="<?php esc_attr_e( 'Product categories', 'roh-heritage' ); ?>">
			<ul>
				<li><a class="roh-tabs__link" href="<?php echo esc_url( roh_theme_url( 'shop' ) ); ?>"<?php echo '' === $roh_category && '' === $roh_collection ? ' aria-current="page"' : ''; ?>><?php esc_html_e( 'All collections', 'roh-heritage' ); ?></a></li>
				<?php foreach ( $roh_cats as $roh_slug => $roh_label ) : ?>
					<li><a class="roh-tabs__link" href="<?php echo esc_url( roh_theme_url( 'product_cat', $roh_slug ) ); ?>"<?php echo $roh_slug === $roh_category ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $roh_label ); ?></a></li>
				<?php endforeach; ?>
			</ul>
		</nav>
		<nav class="roh-tabs roh-tabs--minor" aria-label="<?php esc_attr_e( 'Collections', 'roh-heritage' ); ?>">
			<ul>
				<?php foreach ( roh_theme_expeditions() as $roh_e ) : ?>
					<li><a class="roh-tabs__link" href="<?php echo esc_url( roh_theme_url( 'shop', $roh_e['collection_slug'] ) ); ?>"<?php echo $roh_e['id'] === $roh_expedition ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $roh_e['number'] . ' ' . $roh_e['title'] ); ?></a></li>
				<?php endforeach; ?>
			</ul>
		</nav>
	<?php endif; ?>

	<?php if ( $roh_woo && '' === $roh_expedition && ( is_shop() || is_product_taxonomy() ) ) : ?>
		<?php echo do_blocks( '<!-- wp:woocommerce/legacy-template {"template":"' . ( is_product_taxonomy() ? 'taxonomy-product_cat' : 'archive-product' ) . '"} /-->' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<?php elseif ( $roh_woo ) : ?>
		<?php
		$roh_q = array( 'status' => 'publish', 'limit' => 24 );
		if ( '' !== $roh_expedition ) {
			$roh_q['meta_key']   = '_roh_expedition_id'; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			$roh_q['meta_value'] = $roh_expedition; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
		}
		if ( '' !== $roh_category ) {
			$roh_q['category'] = array( $roh_category );
		}
		$roh_products = wc_get_products( $roh_q );
		?>
		<?php if ( empty( $roh_products ) ) : ?>
			<p class="roh-empty"><?php esc_html_e( 'No products are published for this collection yet.', 'roh-heritage' ); ?></p>
		<?php else : ?>
			<ul class="roh-products">
				<?php foreach ( $roh_products as $roh_p ) : ?>
					<?php $roh_pe = roh_theme_expedition( roh_theme_product_expedition_id( $roh_p->get_id() ) ); ?>
					<li class="roh-product-card">
						<a class="roh-product-card__link" href="<?php echo esc_url( $roh_p->get_permalink() ); ?>">
							<?php if ( $roh_p->get_image_id() ) : ?>
								<?php echo wp_get_attachment_image( $roh_p->get_image_id(), 'woocommerce_thumbnail', false, array( 'loading' => 'lazy', 'class' => 'roh-product-card__img' ) ); ?>
							<?php elseif ( $roh_pe ) : ?>
								<?php echo roh_theme_garment_figure( $roh_pe, array( 'hoodie' ), '', false, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							<?php endif; ?>
							<span class="roh-product-card__name"><?php echo esc_html( $roh_p->get_name() ); ?></span>
						</a>
						<span class="roh-product-card__price"><?php echo wp_kses_post( $roh_p->get_price_html() ); ?></span>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	<?php else : ?>
		<?php
		$roh_products = array_filter(
			roh_theme_fixture_products(),
			static function ( $p ) use ( $roh_category, $roh_expedition ) {
				return ( '' === $roh_category || $p['category'] === $roh_category ) && ( '' === $roh_expedition || (string) $p['expedition_id'] === $roh_expedition );
			}
		);
		?>
		<div class="roh-store-closed" id="cart-status" role="note">
			<p class="roh-store-closed__k"><?php esc_html_e( 'Store not yet open', 'roh-heritage' ); ?></p>
			<p><?php esc_html_e( 'Every product below is a draft. Nothing can be bought until garment blanks, print layouts, costs and samples are approved. Prices shown are planned, not final.', 'roh-heritage' ); ?></p>
		</div>
		<?php if ( empty( $roh_products ) ) : ?>
			<p class="roh-empty"><?php esc_html_e( 'No products in this selection.', 'roh-heritage' ); ?></p>
		<?php else : ?>
			<ul class="roh-products">
				<?php foreach ( $roh_products as $roh_p ) : ?>
					<?php $roh_pe = roh_theme_expedition( (string) $roh_p['expedition_id'] ); ?>
					<li class="roh-product-card">
						<a class="roh-product-card__link" href="<?php echo esc_url( $roh_p['url'] ); ?>">
							<?php
							if ( $roh_pe ) {
								echo roh_theme_garment_figure( $roh_pe, roh_theme_category_garments( (string) $roh_p['category'] ), $roh_cats[ $roh_p['category'] ] ?? '', false, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
							}
							?>
							<span class="roh-product-card__name"><?php echo esc_html( $roh_p['name'] ); ?></span>
						</a>
						<span class="roh-product-card__price"><?php echo esc_html( sprintf( /* translators: %s: price */ __( 'Planned price %s', 'roh-heritage' ), roh_theme_money( (int) $roh_p['regular_price'], (string) $roh_p['currency'] ) ) ); ?></span>
						<?php echo roh_theme_badge( __( 'Draft — not for sale', 'roh-heritage' ), 'draft' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	<?php endif; ?>
</div>
