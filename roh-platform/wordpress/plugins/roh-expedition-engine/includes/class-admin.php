<?php
/**
 * Owner admin screens: Financial Command (ledger, reconciliation, export), milestones, budgets, settings.
 * All actions go through admin-post with nonces and server-side capability checks.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Admin {

	public static function init(): void {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		foreach ( array( 'settle', 'milestone', 'budget', 'settings', 'export', 'seed' ) as $a ) {
			add_action( "admin_post_roh_engine_{$a}", array( __CLASS__, "handle_{$a}" ) );
		}
		add_action( 'admin_enqueue_scripts', function ( $hook ) {
			if ( str_contains( (string) $hook, 'roh-engine' ) ) {
				wp_enqueue_style( 'roh-engine-admin', ROH_ENGINE_URL . 'assets/admin.css', array(), ROH_ENGINE_VERSION );
			}
		} );
	}

	public static function menu(): void {
		add_menu_page( 'ROH Engine', 'ROH Engine', 'roh_view_dashboard', 'roh-engine', array( __CLASS__, 'page_finance' ), 'dashicons-chart-area', 3 );
		add_submenu_page( 'roh-engine', 'Financial Command', 'Financial Command', 'roh_view_dashboard', 'roh-engine', array( __CLASS__, 'page_finance' ) );
		add_submenu_page( 'roh-engine', 'Ledger', 'Ledger', 'roh_manage_finances', 'roh-engine-ledger', array( __CLASS__, 'page_ledger' ) );
		add_submenu_page( 'roh-engine', 'Milestones & Budgets', 'Milestones & Budgets', 'roh_manage_expeditions', 'roh-engine-milestones', array( __CLASS__, 'page_milestones' ) );
		add_submenu_page( 'roh-engine', 'Engine Settings', 'Settings', 'roh_manage_finances', 'roh-engine-settings', array( __CLASS__, 'page_settings' ) );
	}

	private static function m( int $minor ): string {
		return esc_html( Money::format( $minor, (string) Settings::get( 'currency' ) ) );
	}

	private static function notice(): void {
		if ( isset( $_GET['roh_msg'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			echo '<div class="notice notice-info"><p>' . esc_html( sanitize_text_field( wp_unslash( $_GET['roh_msg'] ) ) ) . '</p></div>'; // phpcs:ignore
		}
	}

	private static function demo_banner(): void {
		if ( Funding::is_demo() ) {
			echo '<div class="roh-demo-banner">DEMO DATA — not real transactions. Figures below come from fixture entries flagged <code>is_demo</code>; they disappear automatically once a real order is recorded.</div>';
		}
		if ( ! class_exists( 'WooCommerce' ) ) {
			echo '<div class="notice notice-warning"><p><strong>WooCommerce is not active.</strong> Orders cannot reach the ledger until WooCommerce and the WooCommerce Stripe Gateway are installed on this site. See docs/DEPLOYMENT.md.</p></div>';
		}
	}

	public static function page_finance(): void {
		$d = Funding::owner_dashboard();
		$t = $d['totals'];
		echo '<div class="wrap roh-admin"><h1>Financial Command</h1>';
		self::notice();
		self::demo_banner();
		$fin = current_user_can( 'roh_manage_finances' );
		echo '<div class="roh-kpis">';
		$kpis = array(
			'Gross merchandise sales (net of discounts & refunds)' => $t['gross_merchandise_sales'],
			'Net merchandise contribution'                         => $t['net_contribution'],
			'Expedition allocation — settled (verified)'           => $t['allocated_settled'],
			'Expedition allocation — pending settlement'           => $t['allocated_pending'],
			'Committed costs'                                      => $t['committed_costs'],
			'Funds spent'                                          => $t['spent_costs'],
			'Available expedition cash'                            => $t['available_cash'],
		);
		if ( $fin ) {
			$kpis['ROH operating contribution'] = $t['operating_contribution'];
		}
		foreach ( $kpis as $label => $v ) {
			echo '<div class="roh-kpi"><span>' . esc_html( $label ) . '</span><strong>' . self::m( (int) $v ) . '</strong></div>'; // phpcs:ignore
		}
		echo '</div>';

		echo '<h2>Expedition budget comparison</h2><table class="widefat striped"><thead><tr><th>Expedition</th><th>Status</th><th>Risk</th><th>Budget target</th><th>Settled allocation</th><th>Pending</th><th>Committed</th><th>Spent</th><th>Available</th><th>Progress</th><th>Next milestone</th></tr></thead><tbody>';
		foreach ( $d['expeditions'] as $e ) {
			$next = $e['next_milestone'] ? esc_html( $e['next_milestone']['label'] ) . ' — ' . self::m( (int) $e['next_milestone']['remaining'] ) . ' to go' : 'All milestones reached';
			printf(
				'<tr><td><strong>%1$s</strong> %2$s</td><td>%3$s</td><td>%4$s</td><td>%5$s</td><td>%6$s</td><td>%7$s</td><td>%8$s</td><td>%9$s</td><td>%10$s</td><td>%11$d%%</td><td>%12$s</td></tr>',
				esc_html( $e['expedition_id'] ),
				esc_html( $e['title'] ),
				esc_html( $e['status'] ),
				esc_html( $e['risk_level'] ),
				self::m( (int) $e['budget_target'] ), // phpcs:ignore
				self::m( (int) $e['allocated_settled'] ), // phpcs:ignore
				self::m( (int) $e['allocated_pending'] ), // phpcs:ignore
				self::m( (int) $e['committed_costs'] ), // phpcs:ignore
				self::m( (int) $e['spent_costs'] ), // phpcs:ignore
				self::m( (int) $e['available_cash'] ), // phpcs:ignore
				(int) $e['progress_pct'],
				$next // phpcs:ignore
			);
		}
		echo '</tbody></table>';

		if ( $fin ) {
			echo '<h2>Cash reconciliation</h2><p>Mark orders as settled once the payout containing them has been verified in the payment provider dashboard. Only settled allocation counts toward public progress and milestones.</p>';
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="roh-inline">';
			wp_nonce_field( 'roh_engine_settle' );
			echo '<input type="hidden" name="action" value="roh_engine_settle"><label>Order IDs (comma separated) <input name="order_ids" required pattern="[0-9, ]+"></label> <label>Payout reference <input name="reference" required minlength="3" maxlength="64"></label> ';
			submit_button( 'Mark settled', 'primary', 'submit', false );
			echo '</form>';
			echo '<h2>Recent audit log</h2><table class="widefat striped"><thead><tr><th>When (UTC)</th><th>Action</th><th>Object</th><th>User</th></tr></thead><tbody>';
			foreach ( Audit::recent( 15 ) as $a ) {
				printf( '<tr><td>%s</td><td>%s</td><td>%s %s</td><td>%d</td></tr>', esc_html( $a['created_at'] ), esc_html( $a['action'] ), esc_html( $a['object_type'] ), esc_html( $a['object_id'] ), (int) $a['actor_user_id'] );
			}
			echo '</tbody></table>';
		}
		echo '</div>';
	}

	public static function page_ledger(): void {
		if ( ! current_user_can( 'roh_manage_finances' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'roh' ) );
		}
		$filters = array();
		foreach ( array( 'expedition_id', 'transaction_status', 'settlement_status' ) as $f ) {
			if ( ! empty( $_GET[ $f ] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
				$filters[ $f ] = sanitize_text_field( wp_unslash( $_GET[ $f ] ) ); // phpcs:ignore
			}
		}
		$filters['page'] = isset( $_GET['paged'] ) ? absint( $_GET['paged'] ) : 1; // phpcs:ignore
		$q               = Ledger::query( $filters );
		echo '<div class="wrap roh-admin"><h1>Funding Ledger <small>(append-only)</small></h1>';
		self::demo_banner();
		$export = wp_nonce_url( add_query_arg( array_merge( array( 'action' => 'roh_engine_export' ), $filters ), admin_url( 'admin-post.php' ) ), 'roh_engine_export' );
		echo '<p><a class="button" href="' . esc_url( $export ) . '">Export CSV</a> ' . (int) $q['total'] . ' entries. Amounts in minor units are shown formatted; negative rows are refunds, chargebacks or reversals posted as deltas.</p>';
		$cols = array( 'ledger_entry_id' => '#', 'order_id' => 'Order', 'order_line_id' => 'Line', 'expedition_id' => 'Exp', 'sku' => 'SKU', 'gross_revenue' => 'Gross', 'discounts' => 'Disc.', 'refunds' => 'Refunds', 'production_cost' => 'Prod.', 'processing_fee' => 'Fee', 'fulfillment_cost' => 'Fulfil.', 'reserve_amount' => 'Reserve', 'net_contribution' => 'Net', 'expedition_allocation' => 'Expedition', 'operating_allocation' => 'Operating', 'transaction_status' => 'Type', 'settlement_status' => 'Settlement', 'reconciliation_status' => 'Recon.', 'created_at' => 'Created (UTC)' );
		echo '<div class="roh-scroll"><table class="widefat striped roh-ledger"><thead><tr>';
		foreach ( $cols as $label ) {
			echo '<th>' . esc_html( $label ) . '</th>';
		}
		echo '</tr></thead><tbody>';
		foreach ( $q['rows'] as $r ) {
			echo '<tr' . ( (int) $r['is_demo'] ? ' class="roh-demo-row"' : '' ) . '>';
			foreach ( array_keys( $cols ) as $c ) {
				$v = in_array( $c, Allocation_Calculator::AMOUNT_FIELDS, true ) ? self::m( (int) $r[ $c ] ) : esc_html( (string) $r[ $c ] );
				echo '<td>' . $v . '</td>'; // phpcs:ignore
			}
			echo '</tr>';
		}
		echo '</tbody></table></div>';
		$pages = (int) ceil( $q['total'] / $q['per_page'] );
		if ( $pages > 1 ) {
			echo '<p>' . paginate_links( array( 'base' => add_query_arg( 'paged', '%#%' ), 'format' => '', 'current' => $q['page'], 'total' => $pages ) ) . '</p>'; // phpcs:ignore
		}
		echo '</div>';
	}

	public static function page_milestones(): void {
		echo '<div class="wrap roh-admin"><h1>Milestones &amp; Budgets</h1>';
		self::notice();
		self::demo_banner();
		echo '<p>LOCKED ↔ ELIGIBLE is automatic and based only on <strong>settled</strong> expedition allocation. Every other transition is an owner decision. Reaching a threshold never books travel or spends money.</p>';
		foreach ( Expeditions::all_raw() as $e ) {
			$id = (string) $e['id'];
			echo '<h2>' . esc_html( $id . ' — ' . $e['title'] ) . '</h2><table class="widefat striped"><thead><tr><th>Milestone</th><th>Threshold</th><th>Status</th><th>Owner action</th></tr></thead><tbody>';
			$statuses = Milestones::for_expedition( $id );
			foreach ( $statuses as $m ) {
				$options = Milestones::MANUAL[ $m['status'] ] ?? array();
				echo '<tr><td><strong>' . esc_html( $m['label'] ) . '</strong><br><small>' . esc_html( $m['unlocks'] ) . '</small></td><td>' . self::m( $m['threshold'] ) . '</td><td><span class="roh-badge roh-' . esc_attr( $m['status'] ) . '">' . esc_html( $m['status_label'] ) . '</span></td><td>'; // phpcs:ignore
				if ( $options && current_user_can( 'roh_manage_expeditions' ) ) {
					echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="roh-inline">';
					wp_nonce_field( 'roh_engine_milestone' );
					echo '<input type="hidden" name="action" value="roh_engine_milestone"><input type="hidden" name="expedition_id" value="' . esc_attr( $id ) . '"><input type="hidden" name="key" value="' . esc_attr( $m['key'] ) . '"><select name="to">';
					foreach ( $options as $o ) {
						echo '<option value="' . esc_attr( $o ) . '">' . esc_html( Milestones::LABELS[ $o ] ) . '</option>';
					}
					echo '</select> <input name="note" placeholder="Public operational update" size="40"> ';
					submit_button( 'Update', 'secondary', 'submit', false );
					echo '</form>';
				} else {
					echo '<em>' . ( 'locked' === $m['status'] ? 'Awaiting verified funding' : '—' ) . '</em>';
				}
				echo '</td></tr>';
			}
			echo '</tbody></table>';

			echo '<h3>Itemised budget</h3><table class="widefat striped"><thead><tr><th>Category</th><th>Line</th><th>Estimate</th><th>Estimate status</th><th>Committed</th><th>Spent</th><th>Status</th><th>Record (requires approval reference)</th></tr></thead><tbody>';
			foreach ( Budgets::for_expedition( $id ) as $b ) {
				echo '<tr><td>' . esc_html( $b['category'] ) . '</td><td>' . esc_html( $b['label'] ) . '</td><td>' . self::m( $b['estimate_minor'] ) . '</td><td>' . esc_html( $b['estimate_status'] ) . '</td><td>' . self::m( $b['committed_minor'] ) . '</td><td>' . self::m( $b['spent_minor'] ) . '</td><td>' . esc_html( $b['status'] ) . '</td><td>'; // phpcs:ignore
				if ( current_user_can( 'roh_approve_expenses' ) ) {
					echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="roh-inline">';
					wp_nonce_field( 'roh_engine_budget' );
					echo '<input type="hidden" name="action" value="roh_engine_budget"><input type="hidden" name="line" value="' . (int) $b['id'] . '"><select name="kind"><option value="commit">Commit</option><option value="spend">Spend</option><option value="cancel">Cancel</option></select> <input name="amount" type="number" min="0" step="0.01" placeholder="Amount" style="width:90px"> <input name="approval_ref" placeholder="Approval / invoice ref" size="16"> ';
					submit_button( 'Record', 'secondary', 'submit', false );
					echo '</form>';
				}
				echo '</td></tr>';
			}
			echo '</tbody></table>';
		}
		echo '</div>';
	}

	public static function page_settings(): void {
		if ( ! current_user_can( 'roh_manage_finances' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'roh' ) );
		}
		$s = Settings::all();
		echo '<div class="wrap roh-admin"><h1>Engine Settings</h1>';
		self::notice();
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="roh_engine_settings">';
		wp_nonce_field( 'roh_engine_settings' );
		$fields = array(
			'allocation_bp'         => array( 'Expedition allocation (basis points of positive contribution; 7000 = 70%)', 'bp' ),
			'reserve_bp'            => array( 'Operating reserve (basis points)', 'bp' ),
			'fee_estimate_bp'       => array( 'Payment fee estimate when actual fee unknown (basis points)', 'bp' ),
			'fee_estimate_fixed'    => array( 'Fixed payment fee estimate per order (minor units)', 'minor' ),
			'fulfillment_per_order' => array( 'Fulfillment estimate per order (minor units)', 'minor' ),
			'fulfillment_per_item'  => array( 'Fulfillment estimate per item (minor units)', 'minor' ),
			'fallback_cost_bp'      => array( 'Production cost estimate when no unit cost set (basis points of line total)', 'bp' ),
		);
		echo '<table class="form-table">';
		foreach ( $fields as $k => list( $label ) ) {
			echo '<tr><th><label for="' . esc_attr( $k ) . '">' . esc_html( $label ) . '</label></th><td><input type="number" min="0" id="' . esc_attr( $k ) . '" name="' . esc_attr( $k ) . '" value="' . (int) $s[ $k ] . '"></td></tr>';
		}
		echo '<tr><th>Demo data</th><td><select name="demo_mode">';
		foreach ( array( 'auto' => 'Auto (demo only until first real order)', 'on' => 'Always label as demo', 'off' => 'Off' ) as $v => $l ) {
			echo '<option value="' . esc_attr( $v ) . '"' . selected( $s['demo_mode'], $v, false ) . '>' . esc_html( $l ) . '</option>';
		}
		echo '</select></td></tr></table>';
		submit_button( 'Save settings' );
		echo '</form>';
		if ( current_user_can( 'roh_manage_expeditions' ) ) {
			echo '<h2>Seed content</h2><p>Creates the four founding expeditions, episodes, relic placeholders and placeholder budget lines as <strong>drafts</strong>. Safe to run more than once.</p><form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="roh_engine_seed">';
			wp_nonce_field( 'roh_engine_seed' );
			submit_button( 'Run seeder', 'secondary' );
			echo '</form>';
		}
		echo '</div>';
	}

	private static function back( string $page, string $msg ): void {
		wp_safe_redirect( add_query_arg( array( 'page' => $page, 'roh_msg' => rawurlencode( $msg ) ), admin_url( 'admin.php' ) ) );
		exit;
	}

	public static function handle_settle(): void {
		check_admin_referer( 'roh_engine_settle' );
		if ( ! current_user_can( 'roh_manage_finances' ) ) {
			wp_die( 'Not allowed.', 403 );
		}
		$ids = array_filter( array_map( 'absint', explode( ',', sanitize_text_field( wp_unslash( $_POST['order_ids'] ?? '' ) ) ) ) );
		$ref = substr( sanitize_text_field( wp_unslash( $_POST['reference'] ?? '' ) ), 0, 64 );
		$n   = 0;
		foreach ( $ids as $id ) {
			$n += Ledger::mark_order_settled( $id, 'reconciliation:' . $ref );
		}
		self::back( 'roh-engine', "{$n} ledger entries marked settled." );
	}

	public static function handle_milestone(): void {
		check_admin_referer( 'roh_engine_milestone' );
		$res = Milestones::transition( sanitize_text_field( wp_unslash( $_POST['expedition_id'] ?? '' ) ), sanitize_key( wp_unslash( $_POST['key'] ?? '' ) ), sanitize_key( wp_unslash( $_POST['to'] ?? '' ) ), sanitize_textarea_field( wp_unslash( $_POST['note'] ?? '' ) ) );
		self::back( 'roh-engine-milestones', is_wp_error( $res ) ? $res->get_error_message() : 'Milestone updated.' );
	}

	public static function handle_budget(): void {
		check_admin_referer( 'roh_engine_budget' );
		$amount = Money::to_minor( sanitize_text_field( wp_unslash( $_POST['amount'] ?? '0' ) ), (string) Settings::get( 'currency' ) );
		$res    = Budgets::record( absint( $_POST['line'] ?? 0 ), sanitize_key( wp_unslash( $_POST['kind'] ?? '' ) ), $amount, sanitize_text_field( wp_unslash( $_POST['approval_ref'] ?? '' ) ) );
		self::back( 'roh-engine-milestones', is_wp_error( $res ) ? $res->get_error_message() : 'Budget recorded.' );
	}

	public static function handle_settings(): void {
		check_admin_referer( 'roh_engine_settings' );
		if ( ! current_user_can( 'roh_manage_finances' ) ) {
			wp_die( 'Not allowed.', 403 );
		}
		Settings::update( wp_unslash( $_POST ) ); // Validated/clamped inside.
		self::back( 'roh-engine-settings', 'Settings saved.' );
	}

	public static function handle_export(): void {
		check_admin_referer( 'roh_engine_export' );
		if ( ! current_user_can( 'roh_manage_finances' ) ) {
			wp_die( 'Not allowed.', 403 );
		}
		$filters = array();
		foreach ( array( 'expedition_id', 'transaction_status', 'settlement_status' ) as $f ) {
			if ( ! empty( $_GET[ $f ] ) ) {
				$filters[ $f ] = sanitize_text_field( wp_unslash( $_GET[ $f ] ) );
			}
		}
		nocache_headers();
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="roh-ledger-' . gmdate( 'Ymd-His' ) . '.csv"' );
		echo Ledger::export_csv( $filters ); // phpcs:ignore WordPress.Security.EscapeOutput
		exit;
	}

	public static function handle_seed(): void {
		check_admin_referer( 'roh_engine_seed' );
		if ( ! current_user_can( 'roh_manage_expeditions' ) ) {
			wp_die( 'Not allowed.', 403 );
		}
		$s = Seeder::run( false );
		self::back( 'roh-engine-settings', 'Seeded: ' . wp_json_encode( $s ) );
	}
}
