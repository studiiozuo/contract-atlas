<?php
/**
 * ROH WooCommerce product seeder.
 *
 * Creates (idempotently, by SKU) the 20 draft variable products from data/seed/products.json:
 *   - product categories: t-shirts, hoodies, sweatpants, tracksuits, complete-heritage-sets
 *   - global attribute pa_size with S, M, L, XL, 2XL, 3XL
 *   - WC_Product_Variable parents (status DRAFT) + WC_Product_Variation per size
 *   - prices from integer minor units; single garments: manage_stock = true, stock = 0;
 *     SET/FULL bundle variations: no own stock (they consume component stock — see README)
 *   - meta _roh_expedition_id, _roh_production_cost (estimate), _roh_cost_is_estimate = 1,
 *     _roh_bundle_components (component parent SKUs) for SET / FULL products
 *
 * Usage (CLI only):
 *   php seed-products.php /path/to/wordpress/wp-load.php [--dry-run] [--seed=/path/to/products.json]
 *   (a WordPress root directory is also accepted instead of the wp-load.php path)
 *
 * Requires WooCommerce to be active. Never publishes anything.
 *
 * @package ROH\Integrations\WooCommerce
 */

if ( 'cli' !== PHP_SAPI ) {
	exit( "This script must be run from the command line.\n" );
}

$roh_args    = array_slice( $argv, 1 );
$roh_dry_run = in_array( '--dry-run', $roh_args, true );
$roh_seed    = dirname( __DIR__, 2 ) . '/data/seed/products.json';
$roh_wp_load = null;

foreach ( $roh_args as $roh_arg ) {
	if ( 0 === strpos( $roh_arg, '--seed=' ) ) {
		$roh_seed = substr( $roh_arg, 7 );
	} elseif ( 0 !== strpos( $roh_arg, '--' ) && null === $roh_wp_load ) {
		$roh_wp_load = $roh_arg;
	}
}

if ( null === $roh_wp_load ) {
	fwrite( STDERR, "Usage: php seed-products.php /path/to/wp-load.php [--dry-run] [--seed=products.json]\n" );
	exit( 2 );
}
if ( is_dir( $roh_wp_load ) ) {
	$roh_wp_load = rtrim( $roh_wp_load, '/' ) . '/wp-load.php';
}
if ( ! is_readable( $roh_wp_load ) ) {
	fwrite( STDERR, "wp-load.php not found at: {$roh_wp_load}\n" );
	exit( 2 );
}
if ( ! is_readable( $roh_seed ) ) {
	fwrite( STDERR, "Seed file not found: {$roh_seed}\n" );
	exit( 2 );
}

require_once $roh_wp_load;

if ( ! class_exists( 'WooCommerce' ) ) {
	fwrite( STDERR, "WooCommerce is not active on this site. Install and activate WooCommerce first; nothing was changed.\n" );
	exit( 3 );
}

$roh_data = json_decode( (string) file_get_contents( $roh_seed ), true );
if ( ! is_array( $roh_data ) || empty( $roh_data['products'] ) ) {
	fwrite( STDERR, "Seed file is not valid products JSON.\n" );
	exit( 2 );
}

/**
 * Integer minor units -> WooCommerce decimal price string (2-decimal currencies).
 */
function roh_seed_minor_to_price( int $minor ): string {
	$sign = $minor < 0 ? '-' : '';
	$abs  = abs( $minor );
	return sprintf( '%s%d.%02d', $sign, intdiv( $abs, 100 ), $abs % 100 );
}

function roh_seed_log( string $msg ): void {
	echo $msg . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CLI output.
}

/**
 * Import a theme garment cutout into the media library once (idempotent by source path).
 *
 * @param string $rel    Theme-relative path, e.g. assets/garments/001-tee-front.webp.
 * @param int    $parent Product ID.
 * @param string $alt    Alt text.
 * @return int Attachment ID, 0 on failure.
 */
function roh_seed_import_image( string $rel, int $parent, string $alt ): int {
	$existing = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'meta_key' => '_roh_source_path', 'meta_value' => $rel, 'fields' => 'ids', 'numberposts' => 1 ) ); // phpcs:ignore WordPress.DB.SlowDBQuery
	if ( $existing ) {
		return (int) $existing[0];
	}
	$file = trailingslashit( get_theme_root() ) . 'roh-heritage/' . $rel;
	if ( ! is_readable( $file ) ) {
		roh_seed_log( "WARN image missing: {$rel}" );
		return 0;
	}
	$upload = wp_upload_bits( basename( $file ), null, (string) file_get_contents( $file ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	if ( ! empty( $upload['error'] ) ) {
		roh_seed_log( 'WARN upload failed: ' . $upload['error'] );
		return 0;
	}
	$id = wp_insert_attachment(
		array(
			'post_mime_type' => (string) wp_check_filetype( $upload['file'] )['type'],
			'post_title'     => $alt,
			'post_content'   => 'Cut from the founding ROH design board. Design-board render, not a photograph of a produced garment.',
			'post_status'    => 'inherit',
		),
		$upload['file'],
		$parent
	);
	if ( ! $id || is_wp_error( $id ) ) {
		return 0;
	}
	require_once ABSPATH . 'wp-admin/includes/image.php';
	wp_update_attachment_metadata( $id, wp_generate_attachment_metadata( $id, $upload['file'] ) );
	update_post_meta( $id, '_wp_attachment_image_alt', $alt );
	update_post_meta( $id, '_roh_source_path', $rel );
	return (int) $id;
}

$roh_summary = array(
	'categories_created' => 0,
	'terms_created'      => 0,
	'attribute_created'  => 0,
	'products_created'   => 0,
	'products_existing'  => 0,
	'variations_created' => 0,
	'variations_existing'=> 0,
	'errors'             => 0,
);
$roh_prefix = $roh_dry_run ? '[dry-run] ' : '';

// 1. Categories.
$roh_categories = array(
	't-shirts'               => 'T-Shirts',
	'hoodies'                => 'Hoodies',
	'sweatpants'             => 'Sweatpants',
	'tracksuits'             => 'Tracksuits',
	'complete-heritage-sets' => 'Complete Heritage Sets',
);
$roh_cat_ids = array();
foreach ( $roh_categories as $roh_slug => $roh_name ) {
	$roh_term = get_term_by( 'slug', $roh_slug, 'product_cat' );
	if ( $roh_term ) {
		$roh_cat_ids[ $roh_slug ] = (int) $roh_term->term_id;
		continue;
	}
	roh_seed_log( "{$roh_prefix}create category {$roh_slug}" );
	$roh_summary['categories_created']++;
	if ( ! $roh_dry_run ) {
		$roh_res = wp_insert_term( $roh_name, 'product_cat', array( 'slug' => $roh_slug ) );
		if ( is_wp_error( $roh_res ) ) {
			roh_seed_log( 'ERROR category ' . $roh_slug . ': ' . $roh_res->get_error_message() );
			$roh_summary['errors']++;
			continue;
		}
		$roh_cat_ids[ $roh_slug ] = (int) $roh_res['term_id'];
	}
}

// 2. Global attribute pa_size + terms.
$roh_sizes        = array_map( 'strval', $roh_data['sizes'] ?? array( 'S', 'M', 'L', 'XL', '2XL', '3XL' ) );
$roh_attribute_id = (int) wc_attribute_taxonomy_id_by_name( 'size' );
if ( ! $roh_attribute_id ) {
	roh_seed_log( "{$roh_prefix}create global attribute pa_size" );
	$roh_summary['attribute_created'] = 1;
	if ( ! $roh_dry_run ) {
		$roh_attr = wc_create_attribute(
			array(
				'name'         => 'Size',
				'slug'         => 'size',
				'type'         => 'select',
				'order_by'     => 'menu_order',
				'has_archives' => false,
			)
		);
		if ( is_wp_error( $roh_attr ) ) {
			fwrite( STDERR, 'Could not create attribute pa_size: ' . $roh_attr->get_error_message() . "\n" );
			exit( 4 );
		}
		$roh_attribute_id = (int) $roh_attr;
	}
}
if ( ! $roh_dry_run && ! taxonomy_exists( 'pa_size' ) ) {
	// Attribute taxonomies are registered on init; register it for this request.
	register_taxonomy( 'pa_size', array( 'product', 'product_variation' ), array( 'hierarchical' => false, 'show_ui' => false, 'query_var' => true, 'rewrite' => false ) );
}

$roh_size_terms = array(); // size label => term slug.
foreach ( $roh_sizes as $roh_i => $roh_size ) {
	$roh_slug = sanitize_title( $roh_size );
	$roh_size_terms[ $roh_size ] = $roh_slug;
	if ( $roh_dry_run && ! taxonomy_exists( 'pa_size' ) ) {
		roh_seed_log( "{$roh_prefix}create size term {$roh_size}" );
		$roh_summary['terms_created']++;
		continue;
	}
	if ( get_term_by( 'slug', $roh_slug, 'pa_size' ) ) {
		continue;
	}
	roh_seed_log( "{$roh_prefix}create size term {$roh_size}" );
	$roh_summary['terms_created']++;
	if ( ! $roh_dry_run ) {
		$roh_res = wp_insert_term( $roh_size, 'pa_size', array( 'slug' => $roh_slug ) );
		if ( is_wp_error( $roh_res ) ) {
			roh_seed_log( 'ERROR size term ' . $roh_size . ': ' . $roh_res->get_error_message() );
			$roh_summary['errors']++;
			continue;
		}
		update_term_meta( (int) $roh_res['term_id'], 'order', $roh_i );
	}
}

// Index of single-garment cost estimates per collection/type, for bundle cost estimates.
$roh_cost_index = array();
foreach ( $roh_data['products'] as $roh_p ) {
	if ( null !== ( $roh_p['production_cost_estimate'] ?? null ) ) {
		$roh_cost_index[ $roh_p['expedition_id'] . ':' . $roh_p['type'] ] = (int) $roh_p['production_cost_estimate'];
	}
}

// 3. Products.
foreach ( $roh_data['products'] as $roh_p ) {
	$roh_parent_sku = (string) $roh_p['parent_sku'];
	$roh_exp        = (string) $roh_p['expedition_id'];
	$roh_price      = (int) $roh_p['regular_price'];

	// Bundle components => component parent SKUs, cost = sum of component estimates.
	$roh_components = null;
	$roh_cost       = isset( $roh_p['production_cost_estimate'] ) ? (int) $roh_p['production_cost_estimate'] : null;
	if ( ! empty( $roh_p['bundle_components'] ) ) {
		$roh_components = array();
		$roh_cost       = 0;
		foreach ( (array) $roh_p['bundle_components'] as $roh_type ) {
			$roh_components[] = sprintf( 'ROH-%s-%s-%s', $roh_exp, $roh_type, $roh_p['color'] );
			$roh_cost        += $roh_cost_index[ $roh_exp . ':' . $roh_type ] ?? 0;
		}
	}

	$roh_parent_id = (int) wc_get_product_id_by_sku( $roh_parent_sku );
	if ( $roh_parent_id ) {
		roh_seed_log( "exists  {$roh_parent_sku} (#{$roh_parent_id})" );
		$roh_summary['products_existing']++;
	} else {
		roh_seed_log( "{$roh_prefix}create  {$roh_parent_sku}  {$roh_p['name']}  " . roh_seed_minor_to_price( $roh_price ) . ' (draft)' );
		$roh_summary['products_created']++;
		if ( ! $roh_dry_run ) {
			try {
				$roh_product = new WC_Product_Variable();
				$roh_product->set_name( (string) $roh_p['name'] );
				$roh_product->set_sku( $roh_parent_sku );
				$roh_product->set_status( 'draft' );
				$roh_product->set_catalog_visibility( 'visible' );
				$roh_product->set_manage_stock( false );
				if ( isset( $roh_cat_ids[ $roh_p['category'] ] ) ) {
					$roh_product->set_category_ids( array( $roh_cat_ids[ $roh_p['category'] ] ) );
				}
				$roh_attribute = new WC_Product_Attribute();
				$roh_attribute->set_id( $roh_attribute_id );
				$roh_attribute->set_name( 'pa_size' );
				$roh_attribute->set_options( array_values( $roh_size_terms ) );
				$roh_attribute->set_visible( true );
				$roh_attribute->set_variation( true );
				$roh_product->set_attributes( array( $roh_attribute ) );
				$roh_product->update_meta_data( '_roh_expedition_id', $roh_exp );
				$roh_product->update_meta_data( '_roh_collection_slug', (string) $roh_p['collection_slug'] );
				$roh_product->update_meta_data( '_roh_color_status', (string) ( $roh_p['color_status'] ?? '' ) );
				$roh_product->update_meta_data( '_roh_production_cost', (int) $roh_cost );
				$roh_product->update_meta_data( '_roh_cost_is_estimate', 1 );
				if ( $roh_components ) {
					$roh_product->update_meta_data( '_roh_bundle_components', $roh_components );
				}
				$roh_parent_id = (int) $roh_product->save();
				wp_set_object_terms( $roh_parent_id, array_values( $roh_size_terms ), 'pa_size' );
			} catch ( Exception $e ) {
				roh_seed_log( 'ERROR product ' . $roh_parent_sku . ': ' . $e->getMessage() );
				$roh_summary['errors']++;
				continue;
			}
		}
	}

	// Attach design-board cutouts (front first) when the product has no image yet.
	if ( ! $roh_dry_run && $roh_parent_id && ! empty( $roh_p['images'] ) ) {
		$roh_obj = wc_get_product( $roh_parent_id );
		if ( $roh_obj && ! $roh_obj->get_image_id() ) {
			$roh_ids = array();
			foreach ( (array) $roh_p['images'] as $roh_img ) {
				$roh_alt = sprintf( '%s — %s %s (design board render)', (string) $roh_p['name'], (string) $roh_img['garment'], (string) $roh_img['view'] );
				$roh_aid = roh_seed_import_image( (string) $roh_img['src'], $roh_parent_id, $roh_alt );
				if ( $roh_aid ) {
					$roh_ids[] = $roh_aid;
				}
			}
			if ( $roh_ids ) {
				$roh_obj->set_image_id( array_shift( $roh_ids ) );
				$roh_obj->set_gallery_image_ids( $roh_ids );
				$roh_obj->save();
				roh_seed_log( '  images ' . ( count( $roh_ids ) + 1 ) . " attached to {$roh_parent_sku}" );
			}
		}
	} elseif ( $roh_dry_run && ! empty( $roh_p['images'] ) ) {
		roh_seed_log( '  would attach ' . count( (array) $roh_p['images'] ) . ' design-board images' );
	}

	foreach ( (array) $roh_p['variations'] as $roh_v ) {
		$roh_vsku = (string) $roh_v['sku'];
		$roh_vid  = (int) wc_get_product_id_by_sku( $roh_vsku );
		if ( $roh_vid ) {
			$roh_summary['variations_existing']++;
			continue;
		}
		$roh_summary['variations_created']++;
		if ( $roh_dry_run || ! $roh_parent_id ) {
			continue;
		}
		try {
			$roh_variation = new WC_Product_Variation();
			$roh_variation->set_parent_id( $roh_parent_id );
			$roh_variation->set_sku( $roh_vsku );
			$roh_variation->set_attributes( array( 'pa_size' => $roh_size_terms[ (string) $roh_v['size'] ] ?? sanitize_title( (string) $roh_v['size'] ) ) );
			$roh_variation->set_regular_price( roh_seed_minor_to_price( $roh_price ) );
			if ( $roh_components ) {
				// Bundle variations do not hold stock: availability = min(component variation stock),
				// enforced by ROH\Engine\Bundle_Inventory. Components start at 0, so sets are unavailable.
				$roh_variation->set_manage_stock( false );
				$roh_variation->set_stock_status( 'instock' );
			} else {
				$roh_variation->set_manage_stock( true );
				$roh_variation->set_stock_quantity( (int) ( $roh_p['initial_stock_per_size'] ?? 0 ) );
				$roh_variation->set_stock_status( 'outofstock' );
			}
			$roh_variation->set_status( 'publish' ); // Not purchasable while the parent is a draft.
			$roh_variation->update_meta_data( '_roh_expedition_id', $roh_exp );
			$roh_variation->update_meta_data( '_roh_production_cost', (int) $roh_cost );
			$roh_variation->update_meta_data( '_roh_cost_is_estimate', 1 );
			// Bundle components live on the parent only (the engine's Bundle_Inventory reads the parent
			// and derives component variation SKUs from the size suffix).
			$roh_variation->save();
		} catch ( Exception $e ) {
			roh_seed_log( 'ERROR variation ' . $roh_vsku . ': ' . $e->getMessage() );
			$roh_summary['errors']++;
		}
	}

	if ( ! $roh_dry_run && $roh_parent_id ) {
		WC_Product_Variable::sync( $roh_parent_id );
	}
}

if ( ! $roh_dry_run && function_exists( 'roh_audit' ) ) {
	roh_audit( 'seed_products', 'woocommerce', 'products.json', $roh_summary );
}

roh_seed_log( '' );
roh_seed_log( ( $roh_dry_run ? 'DRY RUN — nothing written. ' : '' ) . 'Summary:' );
foreach ( $roh_summary as $roh_k => $roh_n ) {
	roh_seed_log( sprintf( '  %-20s %d', $roh_k, $roh_n ) );
}
roh_seed_log( 'All products are DRAFTS with stock 0 and ESTIMATED costs. Nothing was published.' );
exit( $roh_summary['errors'] > 0 ? 1 : 0 );
