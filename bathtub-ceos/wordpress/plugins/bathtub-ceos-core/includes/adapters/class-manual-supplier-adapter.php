<?php
/**
 * Manual supplier workflow (Tapstitch or any print-on-demand supplier).
 *
 * There is no Tapstitch connector or documented public API available to this
 * project, so nothing is sent anywhere. The export is a ZIP with:
 *   - products.csv   one row per variation (SKU, colour, size, planned price)
 *   - artwork.csv    one row per print file (placement, file path)
 *   - artwork/…      the separate print-ready SVG artwork (never mockups)
 *   - MANUAL-STEPS.txt
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Manual_Supplier_Adapter implements BC_Supplier_Adapter {

	public function id(): string {
		return 'tapstitch-manual';
	}

	public function label(): string {
		return __( 'Tapstitch — manual export (no API connected)', 'bathtub-ceos-core' );
	}

	public function is_automated(): bool {
		return false;
	}

	public function manual_steps(): array {
		return array(
			__( 'Download the export ZIP for the products you want to validate.', 'bathtub-ceos-core' ),
			__( 'In the supplier dashboard, create each product on the matching blank and upload the SVGs from artwork/ to the placements listed in artwork.csv (convert text to outlines first if the supplier asks).', 'bathtub-ceos-core' ),
			__( 'Order a physical sample yourself if you want one — this plugin never buys anything.', 'bathtub-ceos-core' ),
			__( 'Check the supplier cost, colours and sizes against products.csv. Adjust planned prices on the draft if needed.', 'bathtub-ceos-core' ),
			__( 'When availability is confirmed, approve the product under BATHTUB CEOs → Approvals (tick "Supplier availability confirmed").', 'bathtub-ceos-core' ),
		);
	}

	public function export( array $product_ids ) {
		if ( ! current_user_can( 'edit_products' ) ) {
			return new WP_Error( 'bc_forbidden', __( 'Not allowed.', 'bathtub-ceos-core' ) );
		}
		if ( ! class_exists( 'ZipArchive' ) ) {
			return new WP_Error( 'bc_zip', __( 'The PHP zip extension is required.', 'bathtub-ceos-core' ) );
		}
		$path = wp_tempnam( 'bathtub-ceos-supplier-export.zip' );
		$zip  = new ZipArchive();
		if ( true !== $zip->open( $path, ZipArchive::OVERWRITE ) ) {
			return new WP_Error( 'bc_zip', __( 'Could not create the ZIP.', 'bathtub-ceos-core' ) );
		}
		$products = array( array( 'parent_sku', 'variation_sku', 'product', 'colour', 'size', 'planned_price', 'status', 'supplier_status' ) );
		$artwork  = array( array( 'parent_sku', 'product', 'colour', 'placement', 'file' ) );
		$skus     = array();
		foreach ( array_map( 'intval', $product_ids ) as $id ) {
			$p = wc_get_product( $id );
			if ( ! $p || ! $p->is_type( 'variable' ) ) {
				continue;
			}
			$skus[] = $p->get_sku();
			foreach ( $p->get_children() as $vid ) {
				$v = wc_get_product( $vid );
				if ( ! $v ) {
					continue;
				}
				$a          = $v->get_attributes();
				$products[] = array( $p->get_sku(), $v->get_sku(), $p->get_name(), $a['colour'] ?? '', $a['size'] ?? '', $v->get_regular_price(), $p->get_status(), $p->get_meta( '_bc_supplier_status' ) );
			}
			foreach ( (array) $p->get_meta( '_bc_artwork' ) as $art ) {
				$file = BC_CORE_DIR . 'data/artwork/' . ltrim( (string) ( $art['file'] ?? '' ), '/' );
				$real = realpath( $file );
				if ( ! $real || 0 !== strpos( $real, realpath( BC_CORE_DIR . 'data/artwork' ) ) ) {
					continue;
				}
				$zip->addFile( $real, 'artwork/' . $art['file'] );
				$artwork[] = array( $p->get_sku(), $p->get_name(), $art['colour'] ?? '', $art['placement'] ?? '', 'artwork/' . $art['file'] );
			}
		}
		$zip->addFromString( 'products.csv', self::csv( $products ) );
		$zip->addFromString( 'artwork.csv', self::csv( $artwork ) );
		$steps = "BATHTUB CEOs — supplier export (MANUAL WORKFLOW)\n\nNo supplier API is connected. Nothing was sent, ordered or paid for.\nAll products are drafts until the founder approves them.\nPrices are planned retail, not supplier costs.\n\n";
		foreach ( $this->manual_steps() as $i => $s ) {
			$steps .= ( $i + 1 ) . '. ' . $s . "\n";
		}
		$zip->addFromString( 'MANUAL-STEPS.txt', $steps );
		$zip->close();
		BC_Audit_Log::record( 'supplier.export_generated', 'export', 0, array( 'adapter' => $this->id(), 'skus' => $skus ) );
		return $path;
	}

	private static function csv( array $rows ): string {
		$h = fopen( 'php://temp', 'r+' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		foreach ( $rows as $r ) {
			// Guard against spreadsheet formula injection.
			$r = array_map( static fn( $c ) => preg_match( '/^[=+\-@]/', (string) $c ) ? "'" . $c : $c, $r );
			fputcsv( $h, $r, ',', '"', '\\' );
		}
		rewind( $h );
		$s = stream_get_contents( $h );
		fclose( $h ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		return (string) $s;
	}
}
