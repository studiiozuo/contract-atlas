<?php
/**
 * Bundle inventory for SET (hoodie + sweatpants) and FULL (tee + hoodie + sweatpants) products.
 *
 * Bundle variations do NOT manage their own stock. They consume stock from the matching size
 * variation of each component product. Availability = the minimum component stock.
 * The ledger records the bundle line once (attributed once to its expedition), so component
 * stock movements never create duplicate sales counts.
 *
 * Product meta on the bundle parent: _roh_bundle_components = ["ROH-001-HOOD-BLK","ROH-001-PANT-BLK"]
 * Variation SKUs end with the size code: ROH-001-SET-BLK-M -> component ROH-001-HOOD-BLK-M.
 *
 * NOTE: WooCommerce hook names below were written against WooCommerce's documented
 * wc_reduce_stock_levels() / wc_increase_stock_levels() behaviour and must be verified against the
 * installed WooCommerce version on staging (WooCommerce could not be installed in the build environment).
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Bundle_Inventory {

	public static function init(): void {
		add_action( 'woocommerce_reduce_order_stock', array( __CLASS__, 'reduce_for_order' ), 20, 1 );
		add_action( 'woocommerce_restore_order_stock', array( __CLASS__, 'restore_for_order' ), 20, 1 );
		add_filter( 'woocommerce_product_is_in_stock', array( __CLASS__, 'filter_in_stock' ), 20, 2 );
		add_filter( 'woocommerce_variation_is_purchasable', array( __CLASS__, 'filter_in_stock' ), 20, 2 );
		add_action( 'woocommerce_check_cart_items', array( __CLASS__, 'validate_cart' ) );
	}

	/** Size code from a variation SKU (last dash-separated segment). */
	public static function size_from_sku( string $sku ): string {
		$pos = strrpos( $sku, '-' );
		return false === $pos ? '' : substr( $sku, $pos + 1 );
	}

	/**
	 * Pure: expand cart/order lines into per-component-SKU demand.
	 *
	 * @param array $lines [ ['sku' => 'ROH-001-SET-BLK-M', 'qty' => 2, 'components' => ['ROH-001-HOOD-BLK','ROH-001-PANT-BLK']], ['sku' => 'ROH-001-HOOD-BLK-M', 'qty' => 1, 'components' => null] ]
	 * @return array<string,int> demand keyed by variation SKU (standalone items included).
	 */
	public static function component_demand( array $lines ): array {
		$demand = array();
		foreach ( $lines as $l ) {
			$qty = max( 0, (int) $l['qty'] );
			if ( ! empty( $l['components'] ) ) {
				$size = self::size_from_sku( (string) $l['sku'] );
				foreach ( (array) $l['components'] as $parent_sku ) {
					$k            = $parent_sku . '-' . $size;
					$demand[ $k ] = ( $demand[ $k ] ?? 0 ) + $qty;
				}
			} else {
				$k            = (string) $l['sku'];
				$demand[ $k ] = ( $demand[ $k ] ?? 0 ) + $qty;
			}
		}
		return $demand;
	}

	/** Pure: how many bundles can be sold given component stock levels (null = unmanaged/unlimited). */
	public static function bundle_availability( array $component_skus, array $stock_by_sku ): ?int {
		$min = null;
		foreach ( $component_skus as $sku ) {
			if ( ! array_key_exists( $sku, $stock_by_sku ) ) {
				return 0; // Missing component variation: not sellable.
			}
			$s = $stock_by_sku[ $sku ];
			if ( null === $s ) {
				continue;
			}
			$min = null === $min ? max( 0, (int) $s ) : min( $min, max( 0, (int) $s ) );
		}
		return $min;
	}

	public static function components_for( $product ): array {
		if ( ! $product ) {
			return array();
		}
		$parent = $product->get_parent_id() ? wc_get_product( $product->get_parent_id() ) : $product;
		$raw    = $parent ? $parent->get_meta( '_roh_bundle_components', true ) : '';
		$list   = is_array( $raw ) ? $raw : json_decode( (string) $raw, true );
		return is_array( $list ) ? array_values( array_filter( array_map( 'strval', $list ) ) ) : array();
	}

	private static function component_variation_skus( $variation ): array {
		$size = self::size_from_sku( (string) $variation->get_sku() );
		return array_map( fn( $p ) => $p . '-' . $size, self::components_for( $variation ) );
	}

	public static function filter_in_stock( $in_stock, $product ) {
		if ( ! $product || ! $product->is_type( 'variation' ) || ! self::components_for( $product ) ) {
			return $in_stock;
		}
		$stock = array();
		foreach ( self::component_variation_skus( $product ) as $sku ) {
			$id = wc_get_product_id_by_sku( $sku );
			$p  = $id ? wc_get_product( $id ) : null;
			if ( $p ) {
				$stock[ $sku ] = $p->managing_stock() ? (int) $p->get_stock_quantity() : ( $p->is_in_stock() ? null : 0 );
			}
		}
		$avail = self::bundle_availability( self::component_variation_skus( $product ), $stock );
		return $in_stock && ( null === $avail || $avail > 0 );
	}

	public static function validate_cart(): void {
		if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
			return;
		}
		$lines = array();
		foreach ( WC()->cart->get_cart() as $ci ) {
			$p = $ci['data'] ?? null;
			if ( ! $p ) {
				continue;
			}
			$lines[] = array( 'sku' => (string) $p->get_sku(), 'qty' => (int) $ci['quantity'], 'components' => self::components_for( $p ) ?: null );
		}
		foreach ( self::component_demand( $lines ) as $sku => $need ) {
			$id = wc_get_product_id_by_sku( $sku );
			$p  = $id ? wc_get_product( $id ) : null;
			if ( $p && $p->managing_stock() && ! $p->backorders_allowed() && (int) $p->get_stock_quantity() < $need ) {
				wc_add_notice( sprintf( 'Only %1$d of %2$s available across your cart (including sets).', max( 0, (int) $p->get_stock_quantity() ), esc_html( $p->get_name() ) ), 'error' );
			}
		}
	}

	public static function reduce_for_order( $order ): void {
		self::move_stock( $order, 'decrease' );
	}

	public static function restore_for_order( $order ): void {
		self::move_stock( $order, 'increase' );
	}

	private static function move_stock( $order, string $direction ): void {
		if ( ! $order || ! is_a( $order, 'WC_Order' ) ) {
			return;
		}
		foreach ( $order->get_items( 'line_item' ) as $item ) {
			$p = $item->get_product();
			if ( ! $p || ! self::components_for( $p ) ) {
				continue;
			}
			$reduced = $item->get_meta( '_roh_components_reduced', true );
			if ( 'decrease' === $direction && $reduced ) {
				continue; // Already reduced: idempotent.
			}
			if ( 'increase' === $direction && ! $reduced ) {
				continue;
			}
			$moved = 'decrease' === $direction ? array() : (array) json_decode( (string) $reduced, true );
			if ( 'decrease' === $direction ) {
				$qty = (int) $item->get_quantity();
				foreach ( self::component_variation_skus( $p ) as $sku ) {
					$id = wc_get_product_id_by_sku( $sku );
					$cp = $id ? wc_get_product( $id ) : null;
					if ( $cp && $cp->managing_stock() ) {
						wc_update_product_stock( $cp, $qty, 'decrease' );
						$moved[ $sku ] = $qty;
					}
				}
				$item->update_meta_data( '_roh_components_reduced', wp_json_encode( $moved ) );
			} else {
				foreach ( $moved as $sku => $qty ) {
					$id = wc_get_product_id_by_sku( (string) $sku );
					$cp = $id ? wc_get_product( $id ) : null;
					if ( $cp && $cp->managing_stock() ) {
						wc_update_product_stock( $cp, (int) $qty, 'increase' );
					}
				}
				$item->delete_meta_data( '_roh_components_reduced' );
			}
			$item->save();
			$order->add_order_note( sprintf( 'ROH bundle components %s: %s', 'decrease' === $direction ? 'reduced' : 'restored', wp_json_encode( $moved ) ) );
		}
	}
}
