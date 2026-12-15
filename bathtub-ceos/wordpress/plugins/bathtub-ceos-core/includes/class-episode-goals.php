<?php
/**
 * Fan unlocks for Season 1 episodes (crowdfunding).
 *
 * Each episode can unlock for everyone when its linked merch reaches a unit goal
 * (240 by default) or when chip-ins for that episode reach a money goal the
 * founder sets. Counts come only from real WooCommerce orders that are
 * processing or completed, minus refunds. Nothing is estimated or simulated.
 *
 * Once a goal is reached the unlock is recorded in the audit log and stays
 * (a later refund does not take an episode away from viewers). Only the
 * founder can re-lock, from the Episodes page, and that is audited too.
 *
 * Chip-ins are ordinary WooCommerce products (virtual, draft until the founder
 * prices and publishes them). They are payments to the business, not
 * tax-deductible donations, and the storefront says so.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Episode_Goals {
	const OPTION     = 'bc_episode_goals';
	const TALLY      = 'bc_episode_tally';
	const UNIT_GOAL  = 240;
	const STATUSES   = array( 'processing', 'completed' );

	public static function init(): void {
		add_action( 'woocommerce_order_status_changed', array( __CLASS__, 'recount' ), 20, 0 );
		add_action( 'woocommerce_order_refunded', array( __CLASS__, 'recount' ), 20, 0 );
		add_action( 'admin_post_bc_goals_save', array( __CLASS__, 'save' ) );
		add_action( 'admin_post_bc_goals_recount', array( __CLASS__, 'admin_recount' ) );
	}

	/** @return array<int, array{merch:int[], unit_goal:int, chip_product:int, chip_goal:float}> */
	public static function settings(): array {
		$d   = get_option( self::OPTION );
		$d   = is_array( $d ) ? $d : array();
		$out = array();
		for ( $n = 1; $n <= BC_Episodes::COUNT; $n++ ) {
			$e         = (array) ( $d[ $n ] ?? array() );
			$out[ $n ] = array(
				'merch'        => array_values( array_filter( array_map( 'absint', (array) ( $e['merch'] ?? array() ) ) ) ),
				'unit_goal'    => isset( $e['unit_goal'] ) ? absint( $e['unit_goal'] ) : self::UNIT_GOAL,
				'chip_product' => absint( $e['chip_product'] ?? 0 ),
				'chip_goal'    => max( 0, (float) ( $e['chip_goal'] ?? 0 ) ),
			);
		}
		return $out;
	}

	/** @return array{counted_at:int, eps:array<int, array{units:int, chipped:float, unlocked_at:int, unlocked_by:string}>} */
	public static function tally(): array {
		$t   = get_option( self::TALLY );
		$t   = is_array( $t ) ? $t : array();
		$eps = array();
		for ( $n = 1; $n <= BC_Episodes::COUNT; $n++ ) {
			$e         = (array) ( $t['eps'][ $n ] ?? array() );
			$eps[ $n ] = array(
				'units'       => (int) ( $e['units'] ?? 0 ),
				'chipped'     => (float) ( $e['chipped'] ?? 0 ),
				'unlocked_at' => (int) ( $e['unlocked_at'] ?? 0 ),
				'unlocked_by' => (string) ( $e['unlocked_by'] ?? '' ),
			);
		}
		return array( 'counted_at' => (int) ( $t['counted_at'] ?? 0 ), 'eps' => $eps );
	}

	public static function unlocked( int $n ): bool {
		return (bool) ( self::tally()['eps'][ $n ]['unlocked_at'] ?? 0 );
	}

	/** Recounts every episode from paid orders, then records any goal newly reached. */
	public static function recount(): void {
		if ( ! function_exists( 'wc_get_orders' ) ) {
			return;
		}
		$set   = self::settings();
		$merch = array();
		$chip  = array();
		foreach ( $set as $n => $s ) {
			foreach ( $s['merch'] as $pid ) {
				$merch[ $pid ] = $n;
			}
			if ( $s['chip_product'] ) {
				$chip[ $s['chip_product'] ] = $n;
			}
		}
		$t = self::tally();
		foreach ( $t['eps'] as $n => $e ) {
			$t['eps'][ $n ]['units']   = 0;
			$t['eps'][ $n ]['chipped'] = 0.0;
		}
		if ( $merch || $chip ) {
			$orders = wc_get_orders( array( 'status' => self::STATUSES, 'limit' => -1, 'type' => 'shop_order' ) );
			foreach ( $orders as $order ) {
				foreach ( $order->get_items() as $item_id => $item ) {
					$pid = (int) $item->get_product_id();
					if ( isset( $merch[ $pid ] ) ) {
						$qty = (int) $item->get_quantity() - absint( $order->get_qty_refunded_for_item( $item_id ) );
						$t['eps'][ $merch[ $pid ] ]['units'] += max( 0, $qty );
					}
					if ( isset( $chip[ $pid ] ) ) {
						$net = (float) $item->get_total() - (float) $order->get_total_refunded_for_item( $item_id );
						$t['eps'][ $chip[ $pid ] ]['chipped'] += max( 0, $net );
					}
				}
			}
		}
		foreach ( $t['eps'] as $n => $e ) {
			if ( $e['unlocked_at'] ) {
				continue; // An unlock stays; only the founder can re-lock.
			}
			$s  = $set[ $n ];
			$by = '';
			if ( $s['unit_goal'] > 0 && $e['units'] >= $s['unit_goal'] ) {
				$by = 'merch';
			} elseif ( $s['chip_goal'] > 0 && $e['chipped'] >= $s['chip_goal'] ) {
				$by = 'chip-in';
			}
			if ( $by ) {
				$t['eps'][ $n ]['unlocked_at'] = time();
				$t['eps'][ $n ]['unlocked_by'] = $by;
				BC_Audit_Log::record( 'episodes.fan_unlocked', 'episode', $n, array( 'by' => $by, 'units' => $e['units'], 'chipped' => round( $e['chipped'], 2 ) ) );
			}
		}
		$t['counted_at'] = time();
		update_option( self::TALLY, $t, false );
	}

	private static function product_url( int $id, bool $checkout ): string {
		$p = $id && function_exists( 'wc_get_product' ) ? wc_get_product( $id ) : null;
		if ( ! $p || ! BC_Commerce_Guard::orderable( $p ) ) {
			return '';
		}
		if ( $checkout ) {
			return BC_Settings::get( 'payments_enabled' ) && '' !== $p->get_price() ? add_query_arg( 'add-to-cart', $id, wc_get_checkout_url() ) : '';
		}
		return (string) get_permalink( $id );
	}

	/** Public progress for one episode. Counts are real; links only appear when buying is switched on. */
	public static function public_goal( int $n ): array {
		$s = self::settings()[ $n ];
		$e = self::tally()['eps'][ $n ];
		$merch_url = '';
		foreach ( $s['merch'] as $pid ) {
			$merch_url = self::product_url( $pid, false );
			if ( $merch_url ) {
				break;
			}
		}
		return array(
			'units'       => $e['units'],
			'unit_goal'   => $s['unit_goal'],
			'chipped'     => round( $e['chipped'], 2 ),
			'chip_goal'   => round( $s['chip_goal'], 2 ),
			'currency'    => function_exists( 'get_woocommerce_currency_symbol' ) ? html_entity_decode( get_woocommerce_currency_symbol() ) : '$',
			'merch_linked'=> (bool) $s['merch'],
			'merch_url'   => $merch_url,
			'chip_url'    => self::product_url( $s['chip_product'], true ),
			'unlocked'    => (bool) $e['unlocked_at'],
			'unlocked_by' => $e['unlocked_by'],
		);
	}

	/* ----------------------------------------------------------- admin ---- */

	public static function render_admin(): void {
		$set = self::settings();
		$t   = self::tally();
		echo '<h2 id="fan-unlocks">' . esc_html__( 'Fan unlocks (crowdfunding)', 'bathtub-ceos-core' ) . '</h2>';
		echo '<p>' . esc_html__( 'An episode unlocks for everyone when its linked merch reaches the unit goal, or when its chip-ins reach the money goal. Counts come from paid orders (processing or completed), minus refunds. Leave a goal at 0 to switch that route off. Chip-in products are created as drafts with no price.', 'bathtub-ceos-core' ) . '</p>';
		printf(
			'<p>%s %s</p>',
			esc_html__( 'Last counted:', 'bathtub-ceos-core' ),
			$t['counted_at'] ? esc_html( wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $t['counted_at'] ) ) : esc_html__( 'never', 'bathtub-ceos-core' )
		);
		printf( '<form method="post" action="%s" style="margin-bottom:1em">', esc_url( admin_url( 'admin-post.php' ) ) );
		wp_nonce_field( 'bc_goals_recount' );
		echo '<input type="hidden" name="action" value="bc_goals_recount">';
		submit_button( __( 'Recount now', 'bathtub-ceos-core' ), 'secondary', 'submit', false );
		echo '</form>';

		printf( '<form method="post" action="%s">', esc_url( admin_url( 'admin-post.php' ) ) );
		wp_nonce_field( 'bc_goals_save' );
		echo '<input type="hidden" name="action" value="bc_goals_save"><table class="widefat striped"><thead><tr><th>#</th><th>Merch product IDs</th><th>Unit goal</th><th>Units sold</th><th>Chip-in product</th><th>Chip-in goal</th><th>Chipped in</th><th>Status</th></tr></thead><tbody>';
		foreach ( $set as $n => $s ) {
			$e    = $t['eps'][ $n ];
			$chip = $s['chip_product'] && function_exists( 'wc_get_product' ) ? wc_get_product( $s['chip_product'] ) : null;
			$chip_cell = $chip
				? sprintf( '<a href="%s">#%d</a> · %s', esc_url( (string) get_edit_post_link( $chip->get_id() ) ), (int) $chip->get_id(), esc_html( $chip->get_status() ) )
				: sprintf( '<button class="button" name="create_chip" value="%d">%s</button>', (int) $n, esc_html__( 'Create draft', 'bathtub-ceos-core' ) );
			$status = $e['unlocked_at']
				? sprintf( '<strong>%s</strong> (%s) <label><input type="checkbox" name="g[%d][relock]" value="1"> %s</label>', esc_html__( 'Unlocked', 'bathtub-ceos-core' ), esc_html( $e['unlocked_by'] ), (int) $n, esc_html__( 're-lock', 'bathtub-ceos-core' ) )
				: esc_html__( 'Locked', 'bathtub-ceos-core' );
			printf(
				'<tr><td>%1$d</td><td><input name="g[%1$d][merch]" value="%2$s" placeholder="12, 34" class="regular-text" style="width:10em"></td><td><input type="number" min="0" name="g[%1$d][unit_goal]" value="%3$d" style="width:6em"></td><td>%4$d</td><td>%5$s</td><td><input type="number" min="0" step="0.01" name="g[%1$d][chip_goal]" value="%6$s" style="width:7em"></td><td>%7$s</td><td>%8$s</td></tr>',
				(int) $n,
				esc_attr( implode( ', ', $s['merch'] ) ),
				(int) $s['unit_goal'],
				(int) $e['units'],
				$chip_cell, // phpcs:ignore WordPress.Security.EscapeOutput -- built from escaped parts.
				esc_attr( $s['chip_goal'] ? (string) $s['chip_goal'] : '0' ),
				esc_html( number_format_i18n( $e['chipped'], 2 ) ),
				$status // phpcs:ignore WordPress.Security.EscapeOutput -- built from escaped parts.
			);
		}
		echo '</tbody></table>';
		submit_button( __( 'Save fan unlock goals', 'bathtub-ceos-core' ) );
		echo '</form>';
	}

	private static function guard( string $nonce ): void {
		if ( ! current_user_can( BC_Episodes::CAP ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		check_admin_referer( $nonce );
	}

	private static function back(): void {
		wp_safe_redirect( admin_url( 'admin.php?page=' . BC_Admin::SLUG . '-episodes&saved=1#fan-unlocks' ) );
		exit;
	}

	public static function save(): void {
		self::guard( 'bc_goals_save' );
		$in  = isset( $_POST['g'] ) && is_array( $_POST['g'] ) ? wp_unslash( $_POST['g'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- sanitized per field below.
		$old = self::settings();
		$new = array();
		$t   = self::tally();
		foreach ( $old as $n => $s ) {
			$row       = (array) ( $in[ $n ] ?? array() );
			$new[ $n ] = array(
				'merch'        => array_values( array_filter( array_map( 'absint', preg_split( '/[\s,]+/', (string) ( $row['merch'] ?? '' ) ) ) ) ),
				'unit_goal'    => absint( $row['unit_goal'] ?? self::UNIT_GOAL ),
				'chip_product' => $s['chip_product'],
				'chip_goal'    => max( 0, round( (float) ( $row['chip_goal'] ?? 0 ), 2 ) ),
			);
			if ( ! empty( $row['relock'] ) && $t['eps'][ $n ]['unlocked_at'] ) {
				$t['eps'][ $n ]['unlocked_at'] = 0;
				$t['eps'][ $n ]['unlocked_by'] = '';
				BC_Audit_Log::record( 'episodes.fan_relocked', 'episode', $n, array() );
			}
		}
		$chip = absint( $_POST['create_chip'] ?? 0 ); // phpcs:ignore WordPress.Security.NonceVerification -- verified in guard().
		if ( $chip >= 1 && $chip <= BC_Episodes::COUNT && ! $new[ $chip ]['chip_product'] ) {
			$new[ $chip ]['chip_product'] = self::make_chip( $chip );
		}
		update_option( self::OPTION, $new, false );
		update_option( self::TALLY, $t, false );
		BC_Audit_Log::record( 'episodes.goals_saved', 'season', BC_Episodes::SEASON, array( 'goals' => wp_list_pluck( $new, 'unit_goal' ), 'chip_goals' => wp_list_pluck( $new, 'chip_goal' ) ) );
		self::recount();
		self::back();
	}

	public static function admin_recount(): void {
		self::guard( 'bc_goals_recount' );
		self::recount();
		self::back();
	}

	/** Creates "Episode N · Chip in" as a draft, virtual product with no price. Returns its ID (0 without WooCommerce). */
	private static function make_chip( int $n ): int {
		if ( ! class_exists( 'WC_Product_Simple' ) ) {
			return 0;
		}
		$p = new WC_Product_Simple();
		$p->set_name( sprintf( 'BATHTUB CEOs · Episode %d · Chip in', $n ) );
		$p->set_status( 'draft' );
		$p->set_virtual( true );
		$p->set_catalog_visibility( 'hidden' );
		$p->set_short_description( sprintf( 'Helps unlock Episode %d for everyone. Donations are payments to the studio, not tax-deductible. Thank you for your support in our story.', $n ) );
		$p->update_meta_data( '_bc_episode_chip', $n );
		$p->update_meta_data( '_bc_approval_status', 'draft' );
		$id = (int) $p->save();
		BC_Audit_Log::record( 'episodes.chip_created', 'product', $id, array( 'episode' => $n, 'status' => 'draft', 'price' => null ) );
		return $id;
	}
}
