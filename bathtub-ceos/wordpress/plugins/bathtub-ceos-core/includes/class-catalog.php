<?php
/**
 * Draft catalogue: import from data/catalog.json, and the rows the theme
 * prints for the storefront.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Catalog {

	const COLOURS = array( 'obsidian', 'porcelain', 'chrome', 'bone', 'lime' );

	/**
	 * Storefront rows for the current viewer, in data.js shape. Drafts are
	 * included only for preview viewers.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function rows(): array {
		$statuses = bc_core_viewer_can_see_drafts() ? array( 'publish', 'draft', 'pending' ) : array( 'publish' );
		$ids      = get_posts(
			array(
				'post_type'   => 'product',
				'post_status' => $statuses,
				'fields'      => 'ids',
				'numberposts' => 200,
				'meta_key'    => '_bc_n', // phpcs:ignore WordPress.DB.SlowDBQuery
				'orderby'     => 'meta_value_num',
				'order'       => 'ASC',
			)
		);
		$rows = array();
		foreach ( $ids as $id ) {
			$p = wc_get_product( $id );
			if ( ! $p ) {
				continue;
			}
			$colors = array_values( array_intersect( (array) $p->get_meta( '_bc_colors' ), self::COLOURS ) );
			$live   = 'publish' === $p->get_status();
			$rows[] = array(
				'n'            => (int) $p->get_meta( '_bc_n' ),
				'id'           => (string) $p->get_meta( '_bc_id' ),
				'name'         => $p->get_name(),
				'type'         => (string) $p->get_meta( '_bc_type' ),
				'price'        => (float) $p->get_price(),
				'art'          => (string) $p->get_meta( '_bc_art' ),
				'colors'       => $colors ? $colors : array( 'obsidian' ),
				'tagline'      => wp_strip_all_tags( $p->get_short_description() ),
				'featured'     => $p->is_featured(),
				'status'       => $live ? 'published' : 'draft',
				'supplier'     => 'validated' === $p->get_meta( '_bc_supplier_status' ) ? 'validated' : 'unconfirmed',
				'availability' => $live ? ( BC_Commerce_Guard::orderable( $p ) ? 'Made to order' : 'Coming soon' ) : 'Pre-release',
				'url'          => get_permalink( $id ),
			);
		}
		return $rows;
	}

	public static function source(): array {
		$json = file_get_contents( BC_CORE_DIR . 'data/catalog.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		$data = $json ? json_decode( $json, true ) : null;
		return is_array( $data ) && isset( $data['products'] ) ? $data['products'] : array();
	}

	/**
	 * Create or update the Drop 001 products as DRAFT variable products.
	 * Existing products (matched by SKU) keep their status; prices of live
	 * products are never touched by an import.
	 *
	 * @return array{created:int, updated:int, skipped:int, messages:string[]}
	 */
	public static function import( bool $with_images = true ): array {
		$out    = array( 'created' => 0, 'updated' => 0, 'skipped' => 0, 'messages' => array() );
		$parent = self::term( 'Drop 001', 0 );
		foreach ( self::source() as $row ) {
			$id      = wc_get_product_id_by_sku( $row['sku'] );
			$product = $id ? wc_get_product( $id ) : new WC_Product_Variable();
			if ( ! $product || ! $product->is_type( 'variable' ) ) {
				++$out['skipped'];
				$out['messages'][] = "{$row['sku']}: exists but is not a variable product, skipped";
				continue;
			}
			$is_new = ! $id;
			$live   = ! $is_new && 'publish' === $product->get_status();

			$product->set_name( $row['name'] );
			if ( $is_new ) {
				$product->set_status( 'draft' );
				$product->set_slug( $row['id'] );
				$product->set_sku( $row['sku'] );
			}
			$product->set_short_description( $row['tagline'] );
			$product->set_description(
				$row['tagline'] . "\n\nPart of Drop 001 — The Office Is Everywhere.\n\nDRAFT: blank, print method, materials, care and final price are confirmed with the supplier before publication."
			);
			$product->set_featured( ! empty( $row['featured'] ) );
			$product->set_category_ids( array( self::term( $row['category'], $parent ) ) );

			$colour = new WC_Product_Attribute();
			$colour->set_name( 'Colour' );
			$colour->set_options( wp_list_pluck( $row['colors'], 'name' ) );
			$colour->set_visible( true );
			$colour->set_variation( true );
			$size = new WC_Product_Attribute();
			$size->set_name( 'Size' );
			$size->set_options( $row['sizes'] );
			$size->set_visible( true );
			$size->set_variation( true );
			$product->set_attributes( array( $colour, $size ) );

			foreach ( array(
				'_bc_id'     => $row['id'],
				'_bc_n'      => (int) $row['n'],
				'_bc_type'   => $row['type'],
				'_bc_art'    => $row['art'],
				'_bc_colors' => wp_list_pluck( $row['colors'], 'id' ),
				'_bc_artwork' => $row['artwork'],
			) as $k => $v ) {
				$product->update_meta_data( $k, $v );
			}
			if ( $is_new ) {
				$product->update_meta_data( '_bc_supplier_status', 'unconfirmed' );
			}
			$pid = $product->save();

			if ( $with_images && ! $product->get_image_id() && $row['images'] ) {
				self::attach_images( $product, $row['images'] );
			}
			self::sync_variations( $product, $row, $live );
			WC_Product_Variable::sync( $pid );

			if ( $is_new ) {
				++$out['created'];
			} else {
				++$out['updated'];
			}
		}
		BC_Audit_Log::record( 'catalog.imported', 'catalog', 0, array( 'created' => $out['created'], 'updated' => $out['updated'], 'skipped' => $out['skipped'] ) );
		return $out;
	}

	private static function sync_variations( WC_Product_Variable $product, array $row, bool $live ): void {
		$existing = array();
		foreach ( $product->get_children() as $vid ) {
			$v = wc_get_product( $vid );
			if ( $v ) {
				$existing[ $v->get_sku() ] = $v;
			}
		}
		foreach ( $row['colors'] as $c ) {
			foreach ( $row['sizes'] as $s ) {
				$sku = sprintf( '%s-%s-%s', $row['sku'], strtoupper( substr( $c['id'], 0, 3 ) ), strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', $s ) ) );
				$v   = $existing[ $sku ] ?? new WC_Product_Variation();
				if ( ! isset( $existing[ $sku ] ) ) {
					$v->set_parent_id( $product->get_id() );
					$v->set_sku( $sku );
					$v->set_stock_status( 'outofstock' ); // Not in stock until the supplier confirms.
					$v->set_regular_price( (string) $row['price'] );
				} elseif ( ! $live ) {
					$v->set_regular_price( (string) $row['price'] ); // Drafts follow the planned price.
				}
				$v->set_attributes( array( 'colour' => $c['name'], 'size' => $s ) );
				$v->save();
			}
		}
	}

	private static function attach_images( WC_Product $product, array $images ): void {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';
		$theme = get_template_directory() . '/';
		$ids   = array();
		foreach ( $images as $rel ) {
			$src = $theme . $rel;
			if ( ! is_readable( $src ) ) {
				continue;
			}
			$tmp = wp_tempnam( basename( $src ) );
			copy( $src, $tmp );
			$att = media_handle_sideload(
				array( 'name' => basename( $src ), 'tmp_name' => $tmp ),
				$product->get_id(),
				$product->get_name() . ' — draft mockup (AI-rendered)'
			);
			if ( is_wp_error( $att ) ) {
				wp_delete_file( $tmp );
				continue;
			}
			update_post_meta( $att, '_wp_attachment_image_alt', $product->get_name() . ' — AI-rendered draft mockup, not a photo of manufactured stock' );
			$ids[] = (int) $att;
		}
		if ( $ids ) {
			$product->set_image_id( array_shift( $ids ) );
			$product->set_gallery_image_ids( $ids );
			$product->save();
		}
	}

	private static function term( string $name, int $parent ): int {
		$t = term_exists( $name, 'product_cat', $parent );
		if ( ! $t ) {
			$t = wp_insert_term( $name, 'product_cat', array( 'parent' => $parent ) );
		}
		return is_wp_error( $t ) ? 0 : (int) $t['term_id'];
	}
}
