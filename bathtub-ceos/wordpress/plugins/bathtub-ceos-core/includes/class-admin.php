<?php
/**
 * Admin screens: Approvals, Preview links, Supplier export, Audit log.
 * Every state change is a nonce-checked POST to admin-post.php with a
 * capability check, and is written to the audit log by the class it calls.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Admin {

	const SLUG = 'bathtub-ceos';

	public static function init(): void {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_notices', array( __CLASS__, 'notices' ) );
		foreach ( array( 'approve', 'unpublish', 'price', 'setting', 'link_create', 'link_revoke', 'export', 'audit_csv', 'setup', 'import' ) as $a ) {
			add_action( 'admin_post_bc_' . $a, array( __CLASS__, 'handle_' . $a ) );
		}
	}

	public static function menu(): void {
		add_menu_page( 'BATHTUB CEOs', 'BATHTUB CEOs', 'edit_products', self::SLUG, array( __CLASS__, 'render' ), 'dashicons-store', 56 );
		foreach ( array( 'approvals' => __( 'Approvals', 'bathtub-ceos-core' ), 'links' => __( 'Preview links', 'bathtub-ceos-core' ), 'supplier' => __( 'Supplier export', 'bathtub-ceos-core' ), 'audit' => __( 'Audit log', 'bathtub-ceos-core' ) ) as $tab => $label ) {
			add_submenu_page( self::SLUG, $label, $label, 'edit_products', 'approvals' === $tab ? self::SLUG : self::SLUG . '-' . $tab, array( __CLASS__, 'render' ) );
		}
	}

	private static function url( string $tab = 'approvals', array $args = array() ): string {
		return add_query_arg( $args, admin_url( 'admin.php?page=' . ( 'approvals' === $tab ? self::SLUG : self::SLUG . '-' . $tab ) ) );
	}

	private static function back( string $tab, string $msg, bool $ok = true ): void {
		set_transient( 'bc_notice_' . get_current_user_id(), ( $ok ? '' : '!' ) . $msg, 60 );
		wp_safe_redirect( self::url( $tab ) );
		exit;
	}

	private static function guard( string $action ): void {
		check_admin_referer( 'bc_' . $action );
		if ( ! current_user_can( 'edit_products' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
	}

	public static function notices(): void {
		$key = 'bc_notice_' . get_current_user_id();
		$msg = get_transient( $key );
		if ( ! $msg ) {
			return;
		}
		delete_transient( $key );
		$err = 0 === strpos( $msg, '!' );
		printf( '<div class="notice notice-%s is-dismissible"><p>%s</p></div>', $err ? 'error' : 'success', esc_html( ltrim( $msg, '!' ) ) );
	}

	/* ---------------- handlers ---------------- */

	public static function handle_approve(): void {
		self::guard( 'approve' );
		$id     = absint( $_POST['product_id'] ?? 0 );
		$checks = array();
		foreach ( BC_Approvals::CHECKLIST as $k ) {
			$checks[ $k ] = ! empty( $_POST[ $k ] );
		}
		$r = BC_Approvals::approve_and_publish( $id, $checks, sanitize_text_field( wp_unslash( $_POST['note'] ?? '' ) ) );
		self::back( 'approvals', is_wp_error( $r ) ? $r->get_error_message() : __( 'Approved and published. Logged in the audit log.', 'bathtub-ceos-core' ), ! is_wp_error( $r ) );
	}

	public static function handle_setup(): void {
		self::guard( 'setup' );
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		self::back( 'approvals', BC_Setup::pages() );
	}

	public static function handle_import(): void {
		self::guard( 'import' );
		if ( ! current_user_can( BC_CAP_APPROVE ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		if ( function_exists( 'set_time_limit' ) ) {
			@set_time_limit( 300 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
		}
		$r   = BC_Catalog::import( true );
		$msg = sprintf( __( 'Created %1$d, updated %2$d, skipped %3$d. All new products are drafts; supplier status unconfirmed.', 'bathtub-ceos-core' ), $r['created'], $r['updated'], $r['skipped'] );
		if ( $r['messages'] ) {
			$msg .= ' ' . implode( ' ', array_slice( $r['messages'], 0, 5 ) );
		}
		self::back( 'approvals', $msg );
	}

	public static function handle_unpublish(): void {
		self::guard( 'unpublish' );
		$r = BC_Approvals::unpublish( absint( $_POST['product_id'] ?? 0 ) );
		self::back( 'approvals', is_wp_error( $r ) ? $r->get_error_message() : __( 'Moved back to draft.', 'bathtub-ceos-core' ), ! is_wp_error( $r ) );
	}

	public static function handle_price(): void {
		self::guard( 'price' );
		$r = BC_Approvals::decide_price( absint( $_POST['product_id'] ?? 0 ), 'approve' === ( $_POST['decision'] ?? '' ) );
		self::back( 'approvals', is_wp_error( $r ) ? $r->get_error_message() : __( 'Price request decided.', 'bathtub-ceos-core' ), ! is_wp_error( $r ) );
	}

	public static function handle_setting(): void {
		self::guard( 'setting' );
		$key = sanitize_key( $_POST['key'] ?? '' );
		$r   = BC_Settings::set( $key, ! empty( $_POST['value'] ) );
		self::back( 'approvals', is_wp_error( $r ) ? $r->get_error_message() : __( 'Saved.', 'bathtub-ceos-core' ), ! is_wp_error( $r ) );
	}

	public static function handle_link_create(): void {
		self::guard( 'link_create' );
		$r = BC_Preview_Links::create( sanitize_text_field( wp_unslash( $_POST['label'] ?? '' ) ), absint( $_POST['days'] ?? 7 ) );
		if ( is_wp_error( $r ) ) {
			self::back( 'links', $r->get_error_message(), false );
		}
		// Shown exactly once, to the creator, then discarded.
		set_transient( 'bc_new_link_' . get_current_user_id(), $r['url'], 120 );
		self::back( 'links', __( 'Preview link created. Copy it now — it is shown only once.', 'bathtub-ceos-core' ) );
	}

	public static function handle_link_revoke(): void {
		self::guard( 'link_revoke' );
		$r = BC_Preview_Links::revoke( absint( $_POST['link_id'] ?? 0 ) );
		self::back( 'links', is_wp_error( $r ) ? $r->get_error_message() : __( 'Link revoked. Anyone using it loses access on their next page load.', 'bathtub-ceos-core' ), ! is_wp_error( $r ) );
	}

	public static function handle_export(): void {
		self::guard( 'export' );
		$adapter = BC_Suppliers::get( sanitize_key( $_POST['adapter'] ?? '' ) );
		$ids     = array_map( 'absint', (array) ( $_POST['products'] ?? array() ) );
		if ( ! $adapter || ! $ids ) {
			self::back( 'supplier', __( 'Choose at least one product.', 'bathtub-ceos-core' ), false );
		}
		$path = $adapter->export( $ids );
		if ( is_wp_error( $path ) ) {
			self::back( 'supplier', $path->get_error_message(), false );
		}
		nocache_headers();
		header( 'Content-Type: application/zip' );
		header( 'Content-Disposition: attachment; filename="bathtub-ceos-supplier-export-' . gmdate( 'Ymd-His' ) . '.zip"' );
		header( 'Content-Length: ' . filesize( $path ) );
		readfile( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		wp_delete_file( $path );
		exit;
	}

	public static function handle_audit_csv(): void {
		self::guard( 'audit_csv' );
		BC_Audit_Log::record( 'audit.exported', 'export', 0 );
		nocache_headers();
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="bathtub-ceos-audit-' . gmdate( 'Ymd-His' ) . '.csv"' );
		$out = fopen( 'php://output', 'w' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		fputcsv( $out, array( 'id', 'created_at_utc', 'actor', 'action', 'object_type', 'object_id', 'details' ), ',', '"', '\\' );
		$offset = 0;
		do {
			$rows = BC_Audit_Log::query( 500, $offset );
			foreach ( $rows as $r ) {
				fputcsv( $out, array( $r->id, $r->created_at, $r->actor, $r->action, $r->object_type, $r->object_id, $r->details ), ',', '"', '\\' );
			}
			$offset += 500;
		} while ( count( $rows ) === 500 );
		exit;
	}

	/* ---------------- screens ---------------- */

	public static function render(): void {
		$page = sanitize_key( $_GET['page'] ?? self::SLUG ); // phpcs:ignore WordPress.Security.NonceVerification
		$tab  = self::SLUG === $page ? 'approvals' : substr( $page, strlen( self::SLUG ) + 1 );
		echo '<div class="wrap bc-admin"><h1>BATHTUB CEOs</h1>';
		echo '<style>.bc-admin .bc-card{background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px 20px;margin:16px 0;max-width:1100px}.bc-admin .bc-pill{display:inline-block;padding:2px 8px;border-radius:99px;font-size:12px;background:#f0f0f1}.bc-admin .bc-ok{background:#d7f7e2}.bc-admin .bc-warn{background:#fff3c4}.bc-admin details summary{cursor:pointer;color:#2271b1}.bc-admin code.bc-url{display:block;padding:10px;background:#f6f7f7;word-break:break-all}</style>';
		$tabs = array( 'approvals' => __( 'Approvals', 'bathtub-ceos-core' ), 'links' => __( 'Preview links', 'bathtub-ceos-core' ), 'supplier' => __( 'Supplier export', 'bathtub-ceos-core' ), 'audit' => __( 'Audit log', 'bathtub-ceos-core' ) );
		echo '<nav class="nav-tab-wrapper">';
		foreach ( $tabs as $k => $label ) {
			printf( '<a class="nav-tab%s" href="%s">%s</a>', $k === $tab ? ' nav-tab-active' : '', esc_url( self::url( $k ) ), esc_html( $label ) );
		}
		echo '</nav>';
		$fn = 'screen_' . ( isset( $tabs[ $tab ] ) ? $tab : 'approvals' );
		self::$fn();
		echo '</div>';
	}

	private static function form_open( string $action ): void {
		printf( '<form method="post" action="%s" style="display:inline">', esc_url( admin_url( 'admin-post.php' ) ) );
		printf( '<input type="hidden" name="action" value="bc_%s">', esc_attr( $action ) );
		wp_nonce_field( 'bc_' . $action );
	}

	private static function screen_approvals(): void {
		$can = current_user_can( BC_CAP_APPROVE );
		if ( ! $can ) {
			echo '<div class="notice notice-info inline"><p>' . esc_html__( 'You can view this page. Only the founder (bc_approve) can approve.', 'bathtub-ceos-core' ) . '</p></div>';
		}

		// Store setup (one-click equivalents of `wp bathtub setup` / `wp bathtub import`).
		if ( $can ) {
			$n_products = count( get_posts( array( 'post_type' => 'product', 'post_status' => 'any', 'fields' => 'ids', 'numberposts' => 1 ) ) );
			echo '<div class="bc-card"><h2>' . esc_html__( 'Store setup', 'bathtub-ceos-core' ) . '</h2><p>' . esc_html__( 'Run once after installing. Safe to repeat: pages and products are matched, not duplicated. Imported products are drafts and are never shown as in stock.', 'bathtub-ceos-core' ) . '</p>';
			self::form_open( 'setup' );
			printf( '<button class="button%s">%s</button></form> ', BC_Setup::is_done() ? '' : ' button-primary', BC_Setup::is_done() ? esc_html__( 'Pages ready (run again)', 'bathtub-ceos-core' ) : esc_html__( 'Set up storefront pages', 'bathtub-ceos-core' ) );
			self::form_open( 'import' );
			printf( '<button class="button%s">%s</button></form>', $n_products ? '' : ' button-primary', $n_products ? esc_html__( 'Re-sync Drop 001 drafts', 'bathtub-ceos-core' ) : esc_html__( 'Import Drop 001 as drafts', 'bathtub-ceos-core' ) );
			echo '</div>';
		}

		// Launch switches.
		echo '<div class="bc-card"><h2>' . esc_html__( 'Launch switches', 'bathtub-ceos-core' ) . '</h2><p>' . esc_html__( 'All off by default. Each change is recorded in the audit log.', 'bathtub-ceos-core' ) . '</p><table class="widefat striped"><tbody>';
		$labels = array(
			'site_launched'    => array( __( 'Site public', 'bathtub-ceos-core' ), __( 'Off: visitors see a coming-soon page. You and preview-link holders see the full store.', 'bathtub-ceos-core' ) ),
			'showcase_prerelease' => array( __( 'Pre-release showcase', 'bathtub-ceos-core' ), __( 'On: the public can browse draft products, labelled Pre-release. Nothing can be added to a cart and nothing is shown as in stock.', 'bathtub-ceos-core' ) ),
			'ordering_enabled' => array( __( 'Ordering', 'bathtub-ceos-core' ), __( 'Off: approved products show "Coming soon" and cannot be added to a cart.', 'bathtub-ceos-core' ) ),
			'payments_enabled' => array( __( 'Payments', 'bathtub-ceos-core' ), __( 'Off: no payment method is offered at checkout. Gateways and credentials are configured in WooCommerce → Settings → Payments.', 'bathtub-ceos-core' ) ),
		);
		foreach ( $labels as $key => $l ) {
			$on      = BC_Settings::get( $key );
			$missing = $on ? array() : BC_Settings::preconditions( $key );
			echo '<tr><td style="width:180px"><strong>' . esc_html( $l[0] ) . '</strong><br><span class="bc-pill ' . ( $on ? 'bc-ok' : '' ) . '">' . ( $on ? 'ON' : 'OFF' ) . '</span></td><td>' . esc_html( $l[1] );
			if ( $missing ) {
				echo '<ul style="margin:.5em 0 0 1.2em;list-style:disc">';
				foreach ( $missing as $m ) {
					echo '<li>' . esc_html( $m ) . '</li>';
				}
				echo '</ul>';
			}
			echo '</td><td style="width:160px">';
			if ( $can ) {
				self::form_open( 'setting' );
				printf( '<input type="hidden" name="key" value="%s"><input type="hidden" name="value" value="%d">', esc_attr( $key ), $on ? 0 : 1 );
				$confirm = $on ? '' : sprintf( ' onclick="return confirm(%s)"', esc_attr( wp_json_encode( __( 'Turn this on? This is recorded in the audit log.', 'bathtub-ceos-core' ) ) ) );
				printf( '<button class="button%s"%s %s>%s</button></form>', $on ? '' : ' button-primary', $confirm, $missing ? 'disabled' : '', $on ? esc_html__( 'Turn off', 'bathtub-ceos-core' ) : esc_html__( 'Turn on', 'bathtub-ceos-core' ) );
			}
			echo '</td></tr>';
		}
		echo '</tbody></table></div>';

		// Price requests.
		$reqs = BC_Approvals::pending_price_requests();
		if ( $reqs ) {
			echo '<div class="bc-card"><h2>' . esc_html__( 'Price change requests', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>' . esc_html__( 'Item', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Change', 'bathtub-ceos-core' ) . '</th><th></th></tr></thead><tbody>';
			foreach ( $reqs as $r ) {
				$parts = array();
				foreach ( $r['request'] as $k => $v ) {
					if ( is_array( $v ) && array_key_exists( 'to', $v ) ) {
						$parts[] = $k . ': ' . ( '' === (string) $v['from'] ? '—' : $v['from'] ) . ' → ' . ( '' === (string) $v['to'] ? '—' : $v['to'] );
					}
				}
				echo '<tr><td>' . esc_html( $r['name'] ) . '</td><td>' . esc_html( implode( '; ', $parts ) ) . '</td><td>';
				if ( $can ) {
					foreach ( array( 'approve' => __( 'Approve', 'bathtub-ceos-core' ), 'reject' => __( 'Reject', 'bathtub-ceos-core' ) ) as $d => $lbl ) {
						self::form_open( 'price' );
						printf( '<input type="hidden" name="product_id" value="%d"><input type="hidden" name="decision" value="%s"><button class="button%s">%s</button></form> ', (int) $r['id'], esc_attr( $d ), 'approve' === $d ? ' button-primary' : '', esc_html( $lbl ) );
					}
				}
				echo '</td></tr>';
			}
			echo '</tbody></table></div>';
		}

		// Products.
		$ids = get_posts( array( 'post_type' => 'product', 'post_status' => array( 'draft', 'pending', 'publish', 'private' ), 'fields' => 'ids', 'numberposts' => 200, 'orderby' => 'title', 'order' => 'ASC' ) );
		echo '<div class="bc-card"><h2>' . esc_html__( 'Products', 'bathtub-ceos-core' ) . '</h2><p>' . esc_html__( 'Products can only be published from here, after the checklist. Publishing from the product editor, quick edit, the REST API or WP-CLI is blocked and logged.', 'bathtub-ceos-core' ) . '</p>';
		echo '<table class="widefat striped"><thead><tr><th>' . esc_html__( 'Product', 'bathtub-ceos-core' ) . '</th><th>SKU</th><th>' . esc_html__( 'Status', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Supplier', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Price', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Print files', 'bathtub-ceos-core' ) . '</th><th style="width:38%"></th></tr></thead><tbody>';
		foreach ( $ids as $id ) {
			$p = wc_get_product( $id );
			if ( ! $p ) {
				continue;
			}
			$live = 'publish' === $p->get_status();
			$sup  = 'validated' === $p->get_meta( '_bc_supplier_status' );
			printf(
				'<tr><td><a href="%s">%s</a></td><td>%s</td><td><span class="bc-pill %s">%s</span></td><td><span class="bc-pill %s">%s</span></td><td>%s</td><td>%d</td><td>',
				esc_url( get_edit_post_link( $id ) ),
				esc_html( $p->get_name() ),
				esc_html( $p->get_sku() ),
				$live ? 'bc-ok' : 'bc-warn',
				esc_html( $live ? __( 'Live', 'bathtub-ceos-core' ) : __( 'Draft', 'bathtub-ceos-core' ) ),
				$sup ? 'bc-ok' : 'bc-warn',
				esc_html( $sup ? __( 'Confirmed', 'bathtub-ceos-core' ) : __( 'Unconfirmed', 'bathtub-ceos-core' ) ),
				wp_kses_post( $p->get_price_html() ),
				count( (array) $p->get_meta( '_bc_artwork' ) )
			);
			if ( $can && $live ) {
				self::form_open( 'unpublish' );
				printf( '<input type="hidden" name="product_id" value="%d"><button class="button">%s</button></form>', (int) $id, esc_html__( 'Move back to draft', 'bathtub-ceos-core' ) );
			} elseif ( $can ) {
				echo '<details><summary>' . esc_html__( 'Review and approve…', 'bathtub-ceos-core' ) . '</summary>';
				self::form_open( 'approve' );
				printf( '<input type="hidden" name="product_id" value="%d">', (int) $id );
				$items = array(
					'artwork_final'      => __( 'Artwork is final (separate print files checked)', 'bathtub-ceos-core' ),
					'supplier_confirmed' => __( 'Supplier availability confirmed (blank, colours, sizes, print method)', 'bathtub-ceos-core' ),
					/* translators: %s: price */
					'price_confirmed'    => sprintf( __( 'Price confirmed: %s', 'bathtub-ceos-core' ), wp_strip_all_tags( $p->get_price_html() ) ),
				);
				foreach ( $items as $k => $lbl ) {
					printf( '<label style="display:block;margin:.35em 0"><input type="checkbox" name="%s" value="1"> %s</label>', esc_attr( $k ), esc_html( $lbl ) );
				}
				printf( '<input type="text" name="note" class="regular-text" placeholder="%s" style="margin:.35em 0"><br><button class="button button-primary">%s</button></form></details>', esc_attr__( 'Optional note for the audit log', 'bathtub-ceos-core' ), esc_html__( 'Approve and publish', 'bathtub-ceos-core' ) );
			}
			echo '</td></tr>';
		}
		if ( ! $ids ) {
			echo '<tr><td colspan="7">' . esc_html__( 'No products yet. Run: wp bathtub import', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table></div>';
	}

	private static function screen_links(): void {
		$can = current_user_can( BC_CAP_APPROVE );
		$key = 'bc_new_link_' . get_current_user_id();
		$new = get_transient( $key );
		if ( $new ) {
			delete_transient( $key );
			echo '<div class="bc-card"><h2>' . esc_html__( 'New preview link', 'bathtub-ceos-core' ) . '</h2><p>' . esc_html__( 'Copy it now. Only a hash is stored, so it cannot be shown again.', 'bathtub-ceos-core' ) . '</p><code class="bc-url">' . esc_html( $new ) . '</code></div>';
		}
		echo '<div class="bc-card"><h2>' . esc_html__( 'Create a preview link', 'bathtub-ceos-core' ) . '</h2><p>' . esc_html__( 'Lets someone without an account view the store, including drafts, until it expires or you revoke it. They cannot buy, edit or approve anything.', 'bathtub-ceos-core' ) . '</p>';
		if ( $can ) {
			self::form_open( 'link_create' );
			echo '<p><label>' . esc_html__( 'Label (who it is for)', 'bathtub-ceos-core' ) . '<br><input type="text" name="label" class="regular-text" maxlength="120" required></label></p>';
			echo '<p><label>' . esc_html__( 'Expires after (days, max 30)', 'bathtub-ceos-core' ) . '<br><input type="number" name="days" value="7" min="1" max="30"></label></p>';
			echo '<p><button class="button button-primary">' . esc_html__( 'Create link', 'bathtub-ceos-core' ) . '</button></p></form>';
		}
		echo '</div><div class="bc-card"><h2>' . esc_html__( 'Links', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>ID</th><th>' . esc_html__( 'Label', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Created (UTC)', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Expires (UTC)', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Opened', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'State', 'bathtub-ceos-core' ) . '</th><th></th></tr></thead><tbody>';
		foreach ( BC_Preview_Links::all() as $l ) {
			$state = $l->revoked_at ? __( 'Revoked', 'bathtub-ceos-core' ) : ( strtotime( $l->expires_at . ' UTC' ) <= time() ? __( 'Expired', 'bathtub-ceos-core' ) : __( 'Active', 'bathtub-ceos-core' ) );
			printf( '<tr><td>%d</td><td>%s</td><td>%s</td><td>%s</td><td>%d</td><td>%s</td><td>', (int) $l->id, esc_html( $l->label ), esc_html( $l->created_at ), esc_html( $l->expires_at ), (int) $l->opened_count, esc_html( $state ) );
			if ( $can && ! $l->revoked_at ) {
				self::form_open( 'link_revoke' );
				printf( '<input type="hidden" name="link_id" value="%d"><button class="button">%s</button></form>', (int) $l->id, esc_html__( 'Revoke', 'bathtub-ceos-core' ) );
			}
			echo '</td></tr>';
		}
		echo '</tbody></table></div>';
	}

	private static function screen_supplier(): void {
		foreach ( BC_Suppliers::all() as $a ) {
			echo '<div class="bc-card"><h2>' . esc_html( $a->label() ) . ' <span class="bc-pill ' . ( $a->is_automated() ? 'bc-ok' : 'bc-warn' ) . '">' . esc_html( $a->is_automated() ? __( 'Automated', 'bathtub-ceos-core' ) : __( 'Manual workflow', 'bathtub-ceos-core' ) ) . '</span></h2>';
			echo '<ol>';
			foreach ( $a->manual_steps() as $s ) {
				echo '<li>' . esc_html( $s ) . '</li>';
			}
			echo '</ol>';
			self::form_open( 'export' );
			printf( '<input type="hidden" name="adapter" value="%s"><div style="columns:3;margin:1em 0">', esc_attr( $a->id() ) );
			foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => array( 'draft', 'pending', 'publish' ), 'numberposts' => 200, 'orderby' => 'title', 'order' => 'ASC' ) ) as $p ) {
				printf( '<label style="display:block"><input type="checkbox" name="products[]" value="%d" checked> %s</label>', (int) $p->ID, esc_html( $p->post_title ) );
			}
			echo '</div><button class="button button-primary">' . esc_html__( 'Download export ZIP', 'bathtub-ceos-core' ) . '</button></form></div>';
		}
	}

	private static function screen_audit(): void {
		$paged  = max( 1, absint( $_GET['paged'] ?? 1 ) ); // phpcs:ignore WordPress.Security.NonceVerification
		$per    = 50;
		$total  = BC_Audit_Log::count();
		$rows   = BC_Audit_Log::query( $per, ( $paged - 1 ) * $per );
		echo '<div class="bc-card"><p>' . esc_html__( 'Append-only record of approvals, blocked attempts, preview links, exports and switch changes. Times are UTC. No IP addresses are stored.', 'bathtub-ceos-core' ) . '</p>';
		self::form_open( 'audit_csv' );
		echo '<button class="button">' . esc_html__( 'Download CSV', 'bathtub-ceos-core' ) . '</button></form>';
		echo '<table class="widefat striped" style="margin-top:1em"><thead><tr><th>#</th><th>' . esc_html__( 'When (UTC)', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Who', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Action', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Object', 'bathtub-ceos-core' ) . '</th><th>' . esc_html__( 'Details', 'bathtub-ceos-core' ) . '</th></tr></thead><tbody>';
		foreach ( $rows as $r ) {
			printf( '<tr><td>%d</td><td>%s</td><td>%s</td><td><code>%s</code></td><td>%s</td><td><code style="font-size:11px">%s</code></td></tr>', (int) $r->id, esc_html( $r->created_at ), esc_html( $r->actor ), esc_html( $r->action ), esc_html( $r->object_type . ( $r->object_id ? ' #' . $r->object_id : '' ) ), esc_html( (string) $r->details ) );
		}
		echo '</tbody></table>';
		$pages = (int) ceil( $total / $per );
		if ( $pages > 1 ) {
			echo '<p>' . wp_kses_post( paginate_links( array( 'base' => add_query_arg( 'paged', '%#%' ), 'format' => '', 'current' => $paged, 'total' => $pages ) ) ) . '</p>';
		}
		echo '</div>';
	}
}
