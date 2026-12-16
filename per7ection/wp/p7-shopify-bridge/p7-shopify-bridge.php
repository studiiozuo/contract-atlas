<?php
/**
 * Plugin Name:       PER7ECTION Shopify Bridge
 * Description:       Read-only bridge from the PER7ECTION Shopify storefront to the PER7ECTION District theme: live catalog (prices, variants, availability) via the public storefront JSON, cached server-side, plus routes for collections/products/showroom. Checkout, accounts, orders, discounts and inventory stay in Shopify.
 * Version:           1.0.0
 * Requires at least: 6.4
 * Requires PHP:      7.4
 * Author:            PER7ECTION
 * License:           GPL-2.0-or-later
 * Text Domain:       p7-bridge
 *
 * No credentials are required or stored: only public storefront endpoints are read
 * (the same data any shopper's browser receives). Nothing is ever written to Shopify.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class P7_Shopify_Bridge {
	const OPT      = 'p7_bridge_settings';
	const CACHE    = 'p7_bridge_catalog';
	const LASTGOOD = 'p7_bridge_catalog_last_good';
	const ROUTES   = array( 'showroom', 'about', 'contact', 'shipping', 'returns' );

	public static function init() {
		add_action( 'init', array( __CLASS__, 'rewrites' ) );
		add_filter( 'query_vars', array( __CLASS__, 'query_vars' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'rest' ) );
		add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ) );
		add_action( 'admin_post_p7_bridge_save', array( __CLASS__, 'save_settings' ) );
		add_action( 'admin_post_p7_bridge_refresh', array( __CLASS__, 'refresh_now' ) );
		add_filter( 'redirect_canonical', array( __CLASS__, 'no_canonical_on_routes' ), 10, 2 );
		add_action( 'template_redirect', array( __CLASS__, 'legacy_shopify_paths' ), 1 );
		register_activation_hook( __FILE__, array( __CLASS__, 'activate' ) );
		register_deactivation_hook( __FILE__, 'flush_rewrite_rules' );
	}

	public static function settings() {
		return wp_parse_args(
			get_option( self::OPT, array() ),
			array(
				'shop_domain' => 'https://www.per7ection.us',
				'ttl'         => 300,
			)
		);
	}

	public static function shop() {
		return untrailingslashit( esc_url_raw( self::settings()['shop_domain'] ) );
	}

	/**
	 * Cut-over safety (deploy option A): once www points at WordPress and Shopify lives on
	 * shop.<domain>, old Shopify URLs on www (cart, account, checkout, order status, policies,
	 * pages, apps, search) must keep working. Store pages that have a District equivalent are
	 * 301'd to it; everything else Shopify-only is sent to the same path on the storefront.
	 * Does nothing while the storefront host is this site's own host.
	 */
	public static function legacy_shopify_paths() {
		$shop = wp_parse_url( self::shop() );
		$home = wp_parse_url( home_url() );
		if ( empty( $shop['host'] ) || $shop['host'] === ( $home['host'] ?? '' ) ) {
			return;
		}
		$uri  = wp_unslash( $_SERVER['REQUEST_URI'] ?? '/' ); // phpcs:ignore
		$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
		$map  = array(
			'/pages/about-us'                 => '/about',
			'/pages/contact'                  => '/contact',
			'/policies/shipping-policy'       => '/shipping',
			'/policies/refund-policy'         => '/returns',
		);
		$key = untrailingslashit( $path );
		if ( isset( $map[ $key ] ) ) {
			wp_safe_redirect( home_url( $map[ $key ] ), 301, 'P7 Bridge' );
			exit;
		}
		if ( preg_match( '#^/(cart|account|checkouts?|orders|policies|pages|apps|search|services|tools|discount|gift_cards|challenge|password|[0-9]+/(checkouts|orders))(/|$)#', $path ) ) {
			// 302: these belong to Shopify and may move; not cached as permanent.
			header( 'Location: ' . esc_url_raw( self::shop() . $uri ), true, 302 );
			exit;
		}
	}

	/* ---------- routing ---------- */
	public static function rewrites() {
		add_rewrite_rule( '^(collections|products)/([a-z0-9-]+)/?$', 'index.php?p7_route=$matches[1]&p7_handle=$matches[2]', 'top' );
		add_rewrite_rule( '^(' . implode( '|', self::ROUTES ) . ')/?$', 'index.php?p7_route=$matches[1]', 'top' );
	}

	public static function query_vars( $vars ) {
		$vars[] = 'p7_route';
		$vars[] = 'p7_handle';
		return $vars;
	}

	public static function no_canonical_on_routes( $redirect, $requested ) {
		return get_query_var( 'p7_route' ) ? false : $redirect;
	}

	public static function activate() {
		self::rewrites();
		flush_rewrite_rules();
		self::catalog( true );
	}

	/* ---------- catalog ---------- */
	private static function fetch_json( $path ) {
		$res = wp_remote_get(
			self::shop() . $path,
			array(
				'timeout'    => 12,
				'user-agent' => 'P7-District-Bridge/1.0 (+' . home_url() . ')',
				'headers'    => array( 'Accept' => 'application/json' ),
			)
		);
		if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
			return null;
		}
		$data = json_decode( wp_remote_retrieve_body( $res ), true );
		return is_array( $data ) ? $data : null;
	}

	/**
	 * Live catalog: products (with variants + availability) and collection membership.
	 * Cached for `ttl` seconds; if Shopify is unreachable the last good copy is served.
	 */
	public static function catalog( $force = false ) {
		if ( ! $force ) {
			$cached = get_transient( self::CACHE );
			if ( is_array( $cached ) ) {
				return $cached;
			}
		}
		$products = self::fetch_json( '/products.json?limit=250' );
		$cols     = self::fetch_json( '/collections.json?limit=250' );
		if ( ! $products || empty( $products['products'] ) ) {
			$last = get_option( self::LASTGOOD );
			if ( is_array( $last ) ) {
				$last['stale'] = true;
				set_transient( self::CACHE, $last, 60 ); // retry soon
				return $last;
			}
			return array( 'products' => array(), 'collections' => array(), 'stale' => true );
		}
		$out = array(
			'fetched'     => gmdate( 'c' ),
			'stale'       => false,
			'products'    => array_map( array( __CLASS__, 'slim_product' ), $products['products'] ),
			'collections' => array(),
		);
		foreach ( (array) ( $cols['collections'] ?? array() ) as $c ) {
			$handle  = sanitize_title( $c['handle'] );
			$members = self::fetch_json( '/collections/' . rawurlencode( $handle ) . '/products.json?limit=250' );
			$list    = wp_list_pluck( (array) ( $members['products'] ?? array() ), 'handle' );
			if ( $list ) {
				$out['collections'][] = array( 'handle' => $handle, 'title' => wp_strip_all_tags( $c['title'] ), 'products' => array_values( $list ) );
			}
		}
		set_transient( self::CACHE, $out, max( 60, (int) self::settings()['ttl'] ) );
		update_option( self::LASTGOOD, $out, false );
		return $out;
	}

	private static function slim_product( $p ) {
		return array(
			'id'        => (int) $p['id'],
			'handle'    => sanitize_title( $p['handle'] ),
			'title'     => wp_strip_all_tags( $p['title'] ),
			'body_html' => wp_kses_post( $p['body_html'] ?? '' ),
			'variants'  => array_map(
				function ( $v ) {
					return array(
						'id'               => (int) $v['id'],
						'title'            => sanitize_text_field( $v['title'] ),
						'price'            => sanitize_text_field( $v['price'] ),
						'compare_at_price' => isset( $v['compare_at_price'] ) ? sanitize_text_field( $v['compare_at_price'] ) : null,
						'available'        => (bool) $v['available'],
					);
				},
				(array) $p['variants']
			),
			'images'    => array_map(
				function ( $i ) {
					return array( 'src' => esc_url_raw( $i['src'] ), 'width' => (int) $i['width'], 'height' => (int) $i['height'] );
				},
				(array) $p['images']
			),
		);
	}

	public static function product( $handle ) {
		foreach ( self::catalog()['products'] as $p ) {
			if ( $p['handle'] === $handle ) {
				return $p;
			}
		}
		return null;
	}

	/* ---------- REST: /wp-json/p7/v1/catalog (public, read-only, cached) ---------- */
	public static function rest() {
		register_rest_route(
			'p7/v1',
			'/catalog',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => function () {
					$r = rest_ensure_response( self::catalog() );
					$r->header( 'Cache-Control', 'public, max-age=60' );
					return $r;
				},
			)
		);
	}

	/* ---------- admin ---------- */
	public static function admin_menu() {
		add_options_page( 'PER7ECTION Shopify Bridge', 'PER7ECTION Bridge', 'manage_options', 'p7-bridge', array( __CLASS__, 'admin_page' ) );
	}

	public static function admin_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$s   = self::settings();
		$cat = get_option( self::LASTGOOD );
		?>
		<div class="wrap">
			<h1>PER7ECTION Shopify Bridge</h1>
			<p>Reads the public Shopify storefront. Checkout, customer accounts, orders, order tracking, discounts and inventory remain in Shopify — this plugin never writes to the store and stores no credentials.</p>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<?php wp_nonce_field( 'p7_bridge_save' ); ?>
				<input type="hidden" name="action" value="p7_bridge_save">
				<table class="form-table" role="presentation">
					<tr><th scope="row"><label for="p7-shop">Shopify storefront URL</label></th>
						<td><input id="p7-shop" name="shop_domain" type="url" class="regular-text" value="<?php echo esc_attr( $s['shop_domain'] ); ?>"></td></tr>
					<tr><th scope="row"><label for="p7-ttl">Cache seconds</label></th>
						<td><input id="p7-ttl" name="ttl" type="number" min="60" max="3600" value="<?php echo esc_attr( (string) $s['ttl'] ); ?>"></td></tr>
				</table>
				<?php submit_button( 'Save settings' ); ?>
			</form>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<?php wp_nonce_field( 'p7_bridge_refresh' ); ?>
				<input type="hidden" name="action" value="p7_bridge_refresh">
				<?php submit_button( 'Refresh catalog now', 'secondary' ); ?>
			</form>
			<h2>Last good sync</h2>
			<p><?php echo $cat ? esc_html( sprintf( '%s — %d products, %d collections', $cat['fetched'], count( $cat['products'] ), count( $cat['collections'] ) ) ) : 'Never'; ?></p>
		</div>
		<?php
	}

	public static function save_settings() {
		if ( ! current_user_can( 'manage_options' ) || ! check_admin_referer( 'p7_bridge_save' ) ) {
			wp_die( 'Not allowed' );
		}
		$shop = esc_url_raw( wp_unslash( $_POST['shop_domain'] ?? '' ) );
		if ( ! wp_http_validate_url( $shop ) || 0 !== strpos( $shop, 'https://' ) ) {
			wp_die( 'Storefront URL must be https://' );
		}
		update_option( self::OPT, array( 'shop_domain' => $shop, 'ttl' => min( 3600, max( 60, absint( $_POST['ttl'] ?? 300 ) ) ) ) );
		delete_transient( self::CACHE );
		wp_safe_redirect( admin_url( 'options-general.php?page=p7-bridge&saved=1' ) );
		exit;
	}

	public static function refresh_now() {
		if ( ! current_user_can( 'manage_options' ) || ! check_admin_referer( 'p7_bridge_refresh' ) ) {
			wp_die( 'Not allowed' );
		}
		self::catalog( true );
		wp_safe_redirect( admin_url( 'options-general.php?page=p7-bridge&refreshed=1' ) );
		exit;
	}
}

P7_Shopify_Bridge::init();

/** Template helpers for the theme. */
function p7_bridge_catalog() {
	return P7_Shopify_Bridge::catalog();
}
function p7_bridge_shop() {
	return P7_Shopify_Bridge::shop();
}
