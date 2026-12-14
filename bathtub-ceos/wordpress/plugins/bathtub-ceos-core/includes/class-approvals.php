<?php
/**
 * Human approval gates.
 *
 * 1. Publishing: a product can only go from draft to public through
 *    BC_Approvals::approve_and_publish(), which needs the bc_approve
 *    capability and a completed checklist (artwork final, supplier
 *    availability confirmed, price confirmed). Every other route (editor
 *    Publish button, quick edit, REST API, WP-CLI, imports) is forced back
 *    to draft and the attempt is audited.
 * 2. Prices on live products: any change is held as a price request and
 *    the old price stays until the founder approves it.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Approvals {

	/** Product ID currently being published through the approval flow. */
	private static int $allow_publish = 0;
	/** Product/variation ID whose price change is being applied after approval. */
	private static int $allow_price = 0;

	const PUBLIC_STATUSES = array( 'publish', 'future', 'private' );
	const CHECKLIST       = array( 'artwork_final', 'supplier_confirmed', 'price_confirmed' );

	public static function init(): void {
		add_filter( 'wp_insert_post_data', array( __CLASS__, 'gate_publish' ), 99, 2 );
		add_action( 'transition_post_status', array( __CLASS__, 'gate_transition' ), 1, 3 );
		add_action( 'woocommerce_before_product_object_save', array( __CLASS__, 'gate_price' ) );
		add_action( 'woocommerce_before_product_variation_object_save', array( __CLASS__, 'gate_price' ) );
	}

	/* ------------------------------------------------------------------
	 * Publish gate
	 * ------------------------------------------------------------------ */

	/**
	 * @param array $data    Sanitized post data about to be written.
	 * @param array $postarr Raw post array.
	 */
	public static function gate_publish( array $data, array $postarr ): array {
		if ( 'product' !== ( $data['post_type'] ?? '' ) || ! in_array( $data['post_status'] ?? '', self::PUBLIC_STATUSES, true ) ) {
			return $data;
		}
		$id  = (int) ( $postarr['ID'] ?? 0 );
		$was = $id ? get_post_status( $id ) : 'new';
		if ( in_array( $was, self::PUBLIC_STATUSES, true ) || ( $id && self::$allow_publish === $id ) ) {
			return $data; // Already live (edits allowed; prices are gated separately) or approved right now.
		}
		$data['post_status'] = 'draft';
		self::blocked( $id, (string) ( $postarr['post_status'] ?? '' ) );
		return $data;
	}

	/**
	 * Second line of defence for writes that skip wp_insert_post_data.
	 */
	public static function gate_transition( string $new, string $old, WP_Post $post ): void {
		if ( 'product' !== $post->post_type || ! in_array( $new, self::PUBLIC_STATUSES, true ) || in_array( $old, self::PUBLIC_STATUSES, true ) || self::$allow_publish === (int) $post->ID ) {
			return;
		}
		global $wpdb;
		$wpdb->update( $wpdb->posts, array( 'post_status' => 'draft' ), array( 'ID' => $post->ID ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		clean_post_cache( $post->ID );
		$post->post_status = 'draft';
		self::blocked( (int) $post->ID, $new );
	}

	private static function blocked( int $id, string $requested ): void {
		static $seen = array();
		if ( isset( $seen[ $id ] ) ) {
			return;
		}
		$seen[ $id ] = true;
		BC_Audit_Log::record( 'product.publish_blocked', 'product', $id, array( 'requested_status' => $requested ) );
		if ( get_current_user_id() ) {
			set_transient( 'bc_notice_' . get_current_user_id(), __( 'BATHTUB CEOs: products stay drafts until the founder approves them under BATHTUB CEOs → Approvals. The product was saved as a draft.', 'bathtub-ceos-core' ), 60 );
		}
	}

	/**
	 * Approve a draft product and publish it.
	 *
	 * @param array<string, bool> $checklist Must contain every CHECKLIST key as true.
	 * @return true|WP_Error
	 */
	public static function approve_and_publish( int $product_id, array $checklist, string $note = '' ) {
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			return new WP_Error( 'bc_forbidden', __( 'Only the founder can approve products.', 'bathtub-ceos-core' ) );
		}
		$product = wc_get_product( $product_id );
		if ( ! $product || 'product' !== get_post_type( $product_id ) ) {
			return new WP_Error( 'bc_not_found', __( 'Product not found.', 'bathtub-ceos-core' ) );
		}
		$missing = array_diff( self::CHECKLIST, array_keys( array_filter( $checklist ) ) );
		if ( $missing ) {
			BC_Audit_Log::record( 'product.approval_incomplete', 'product', $product_id, array( 'missing' => array_values( $missing ) ) );
			return new WP_Error( 'bc_checklist', __( 'Tick every item on the checklist to approve.', 'bathtub-ceos-core' ) );
		}
		if ( '' === (string) $product->get_price() ) {
			return new WP_Error( 'bc_no_price', __( 'Set a price before approving.', 'bathtub-ceos-core' ) );
		}

		$product->update_meta_data( '_bc_supplier_status', 'validated' );
		$product->update_meta_data(
			'_bc_approval',
			array(
				'by'     => get_current_user_id(),
				'at'     => current_time( 'mysql', true ),
				'price'  => self::price_snapshot( $product ),
				'checks' => self::CHECKLIST,
				'note'   => sanitize_text_field( $note ),
			)
		);
		$product->save();

		// Supplier availability is confirmed (made to order), so variations can be offered.
		if ( $product->is_type( 'variable' ) ) {
			foreach ( $product->get_children() as $vid ) {
				$v = wc_get_product( $vid );
				if ( $v ) {
					$v->set_stock_status( 'instock' );
					$v->save();
				}
			}
		} else {
			$product->set_stock_status( 'instock' );
			$product->save();
		}

		self::$allow_publish = $product_id;
		$r                   = wp_update_post( array( 'ID' => $product_id, 'post_status' => 'publish' ), true );
		self::$allow_publish = 0;
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		if ( 'variable' === $product->get_type() ) {
			WC_Product_Variable::sync( $product_id );
		}
		BC_Audit_Log::record( 'product.approved_published', 'product', $product_id, array( 'sku' => $product->get_sku(), 'price' => self::price_snapshot( $product ), 'note' => sanitize_text_field( $note ) ) );
		return true;
	}

	/**
	 * Take a product back to draft (always allowed for the founder).
	 *
	 * @return true|WP_Error
	 */
	public static function unpublish( int $product_id ) {
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			return new WP_Error( 'bc_forbidden', __( 'Only the founder can unpublish products.', 'bathtub-ceos-core' ) );
		}
		$r = wp_update_post( array( 'ID' => $product_id, 'post_status' => 'draft' ), true );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		BC_Audit_Log::record( 'product.unpublished', 'product', $product_id );
		return true;
	}

	/**
	 * @return int[] IDs of published products.
	 */
	public static function live_product_ids(): array {
		return array_map( 'intval', get_posts( array( 'post_type' => 'product', 'post_status' => 'publish', 'fields' => 'ids', 'numberposts' => -1 ) ) );
	}

	/* ------------------------------------------------------------------
	 * Price gate (live products only; drafts are priced freely and the
	 * price is confirmed in the publish checklist)
	 * ------------------------------------------------------------------ */

	public static function gate_price( WC_Product $product ): void {
		$id = $product->get_id();
		if ( ! $id || self::$allow_price === $id ) {
			return;
		}
		$parent = $product->get_parent_id() ? $product->get_parent_id() : $id;
		if ( 'publish' !== get_post_status( $parent ) ) {
			return;
		}
		$changes = $product->get_changes();
		$keys    = array_intersect( array( 'regular_price', 'sale_price', 'date_on_sale_from', 'date_on_sale_to' ), array_keys( $changes ) );
		if ( ! $keys ) {
			return;
		}
		$orig    = $product->get_data();
		$request = array( 'by' => get_current_user_id(), 'at' => current_time( 'mysql', true ) );
		$diff    = false;
		foreach ( $keys as $k ) {
			$from = $orig[ $k ] ?? '';
			$to   = $changes[ $k ];
			if ( (string) self::scalar( $from ) === (string) self::scalar( $to ) ) {
				continue;
			}
			$diff            = true;
			$request[ $k ] = array( 'from' => self::scalar( $from ), 'to' => self::scalar( $to ) );
			$product->{'set_' . $k}( $from ); // Keep the approved value.
		}
		if ( ! $diff ) {
			return;
		}
		$product->update_meta_data( '_bc_price_request', $request );
		BC_Audit_Log::record( 'price.change_requested', 'product', $id, $request );
		if ( get_current_user_id() ) {
			set_transient( 'bc_notice_' . get_current_user_id(), __( 'BATHTUB CEOs: price changes on live products need founder approval. The current price was kept and a price request was filed under BATHTUB CEOs → Approvals.', 'bathtub-ceos-core' ), 60 );
		}
	}

	/**
	 * Apply or reject a pending price request.
	 *
	 * @return true|WP_Error
	 */
	public static function decide_price( int $id, bool $approve ) {
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			return new WP_Error( 'bc_forbidden', __( 'Only the founder can approve price changes.', 'bathtub-ceos-core' ) );
		}
		$product = wc_get_product( $id );
		$req     = $product ? $product->get_meta( '_bc_price_request' ) : null;
		if ( ! $product || ! is_array( $req ) ) {
			return new WP_Error( 'bc_not_found', __( 'No pending price request.', 'bathtub-ceos-core' ) );
		}
		$product->delete_meta_data( '_bc_price_request' );
		if ( $approve ) {
			foreach ( array( 'regular_price', 'sale_price', 'date_on_sale_from', 'date_on_sale_to' ) as $k ) {
				if ( isset( $req[ $k ]['to'] ) ) {
					$product->{'set_' . $k}( $req[ $k ]['to'] );
				}
			}
		}
		self::$allow_price = $id;
		$product->save();
		self::$allow_price = 0;
		if ( $product->get_parent_id() ) {
			WC_Product_Variable::sync( $product->get_parent_id() );
		}
		BC_Audit_Log::record( $approve ? 'price.change_approved' : 'price.change_rejected', 'product', $id, $req );
		return true;
	}

	/**
	 * @return array<int, array{id:int, name:string, request:array}>
	 */
	public static function pending_price_requests(): array {
		$ids = get_posts(
			array(
				'post_type'   => array( 'product', 'product_variation' ),
				'post_status' => 'any',
				'fields'      => 'ids',
				'numberposts' => 100,
				'meta_key'    => '_bc_price_request', // phpcs:ignore WordPress.DB.SlowDBQuery
			)
		);
		$out = array();
		foreach ( $ids as $id ) {
			$p = wc_get_product( $id );
			if ( $p && is_array( $p->get_meta( '_bc_price_request' ) ) ) {
				$out[] = array( 'id' => (int) $id, 'name' => $p->get_name(), 'request' => $p->get_meta( '_bc_price_request' ) );
			}
		}
		return $out;
	}

	private static function price_snapshot( WC_Product $p ): array {
		if ( $p->is_type( 'variable' ) ) {
			$prices = $p->get_variation_prices( true );
			return array( 'min' => $prices['price'] ? min( $prices['price'] ) : '', 'max' => $prices['price'] ? max( $prices['price'] ) : '' );
		}
		return array( 'regular' => $p->get_regular_price(), 'sale' => $p->get_sale_price() );
	}

	private static function scalar( $v ) {
		if ( $v instanceof WC_DateTime ) {
			return $v->date( 'c' );
		}
		return is_scalar( $v ) || null === $v ? $v : wp_json_encode( $v );
	}
}
