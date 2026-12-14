<?php
/**
 * Supplier adapter contract.
 *
 * An adapter turns approved artwork + product data into whatever a
 * print-on-demand supplier needs. Adapters that cannot talk to a supplier
 * API are "manual": they build an export package and list the steps a human
 * takes in the supplier's dashboard. No adapter places orders, spends money
 * or changes supplier settings on its own.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

interface BC_Supplier_Adapter {

	/** Stable id, e.g. "tapstitch-manual". */
	public function id(): string;

	/** Human label. */
	public function label(): string;

	/** True only if the adapter talks to a real, configured supplier API. */
	public function is_automated(): bool;

	/** Steps a human takes with the export (manual adapters). @return string[] */
	public function manual_steps(): array;

	/**
	 * Build an export package for the given product IDs.
	 *
	 * @param int[] $product_ids WooCommerce product IDs.
	 * @return string|WP_Error Absolute path to a ZIP file.
	 */
	public function export( array $product_ids );
}

/**
 * Registry. Third parties (or a future API adapter) hook
 * `bc_core_supplier_adapters` to add one.
 */
final class BC_Suppliers {

	/** @return array<string, BC_Supplier_Adapter> */
	public static function all(): array {
		$list = apply_filters( 'bc_core_supplier_adapters', array( new BC_Manual_Supplier_Adapter() ) );
		$out  = array();
		foreach ( $list as $a ) {
			if ( $a instanceof BC_Supplier_Adapter ) {
				$out[ $a->id() ] = $a;
			}
		}
		return $out;
	}

	public static function get( string $id ): ?BC_Supplier_Adapter {
		return self::all()[ $id ] ?? null;
	}
}
