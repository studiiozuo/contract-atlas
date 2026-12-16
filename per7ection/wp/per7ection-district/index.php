<?php
/**
 * PER7ECTION District — single app shell.
 * <main> is server-rendered with real, crawlable HTML for the current route (works with JS off:
 * every product links to its Shopify product page). The app then enhances it in place.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$route  = p7_route();
$handle = sanitize_title( (string) get_query_var( 'p7_handle' ) );
$cat    = p7_catalog();
$shop   = p7_shop();
$by     = array();
foreach ( $cat['products'] as $p ) {
	$by[ $p['handle'] ] = $p;
}
if ( ( 'products' === $route && ! isset( $by[ $handle ] ) ) ) {
	status_header( 404 );
}
$avail = function ( $p ) {
	return array_values( array_map( function ( $v ) { return $v['title']; }, array_filter( $p['variants'], function ( $v ) { return $v['available']; } ) ) );
};
$price = function ( $p ) {
	return min( array_map( function ( $v ) { return (float) $v['price']; }, $p['variants'] ) );
};
$card = function ( $p ) use ( $avail, $price ) {
	$img = $p['images'][0]['src'] ?? '';
	$in  = $avail( $p );
	?>
	<li class="ssr-card">
		<a href="<?php echo esc_url( p7_url( '/products/' . $p['handle'] ) ); ?>">
			<?php if ( $img ) : ?><img src="<?php echo esc_url( add_query_arg( 'width', 600, $img ) ); ?>" alt="<?php echo esc_attr( $p['title'] ); ?>" width="600" height="800" loading="lazy"><?php endif; ?>
			<strong><?php echo esc_html( $p['title'] ); ?></strong>
			<span><?php echo esc_html( p7_money( $price( $p ) ) ); ?> · <?php echo $in ? esc_html( 'In stock: ' . implode( ', ', $in ) ) : 'Sold out'; ?></span>
		</a>
	</li>
	<?php
};
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="<?php echo esc_url( p7_asset( 'assets/brand/mark-white.png' ) ); ?>">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?> data-view="<?php echo esc_attr( $route ); ?>">
<?php wp_body_open(); ?>
<a class="skip" href="#main">Skip to content</a>
<header class="hdr" id="hdr">
	<a class="hdr__brand" href="<?php echo esc_url( p7_url( '/' ) ); ?>" data-link aria-label="PER7ECTION home">
		<img src="<?php echo esc_url( p7_asset( 'assets/brand/mark-white.png' ) ); ?>" alt="" width="28" height="28"><span>PER<b>7</b>ECTION</span>
	</a>
	<nav class="hdr__nav" aria-label="Primary">
		<a href="<?php echo esc_url( p7_url( '/collections/v2-sweatsuits' ) ); ?>" data-link>V2 Sets</a>
		<a href="<?php echo esc_url( p7_url( '/collections/signature-nylon-pieces' ) ); ?>" data-link>Nylon</a>
		<a href="<?php echo esc_url( p7_url( '/collections/all' ) ); ?>" data-link>Shop All</a>
		<a href="<?php echo esc_url( p7_url( '/showroom' ) ); ?>" data-link>Showroom</a>
		<a href="<?php echo esc_url( p7_url( '/about' ) ); ?>" data-link>About</a>
	</nav>
	<div class="hdr__tools">
		<a class="hdr__icon hide-sm" href="<?php echo esc_url( $shop . '/account' ); ?>" aria-label="Account (opens per7ection.us)">Account</a>
		<button class="hdr__cart" id="cartBtn" type="button" aria-controls="cart" aria-expanded="false">Bag <span class="count" id="cartCount">0</span></button>
	</div>
</header>
<div class="ticker" aria-hidden="true"><div class="ticker__track"><?php echo str_repeat( '<span>OUR LIFESTYLES ARE PER7ECT</span><span>Los Angeles, CA</span><span>FREE U.S. SHIPPING</span>', 3 ); // phpcs:ignore ?></div></div>

<main id="main" tabindex="-1">
	<div class="wrap ssr">
	<?php if ( 'products' === $route && isset( $by[ $handle ] ) ) : $p = $by[ $handle ]; $in = $avail( $p ); ?>
		<h1 class="display sm"><?php echo esc_html( $p['title'] ); ?></h1>
		<p class="price"><?php echo esc_html( p7_money( $price( $p ) ) ); ?></p>
		<p><?php echo $in ? esc_html( 'Sizes in stock: ' . implode( ', ', $in ) ) : 'Currently sold out'; ?></p>
		<?php foreach ( array_slice( $p['images'], 0, 2 ) as $im ) : ?>
			<img src="<?php echo esc_url( add_query_arg( 'width', 900, $im['src'] ) ); ?>" alt="<?php echo esc_attr( $p['title'] ); ?>" width="900" height="1200" loading="lazy">
		<?php endforeach; ?>
		<div class="ssr-desc"><?php echo wp_kses_post( $p['body_html'] ); ?></div>
		<p><a class="btn" href="<?php echo esc_url( $shop . '/products/' . $p['handle'] ); ?>">Buy on per7ection.us</a></p>
	<?php elseif ( 'collections' === $route ) :
		$list = array();
		$title = 'Shop everything';
		if ( 'all' === $handle ) {
			$list = $cat['products'];
		} else {
			foreach ( $cat['collections'] as $c ) {
				if ( $c['handle'] === $handle ) {
					$title = $c['title'];
					foreach ( $c['products'] as $h ) {
						if ( isset( $by[ $h ] ) ) {
							$list[] = $by[ $h ];
						}
					}
				}
			}
		}
		?>
		<h1 class="display sm"><?php echo esc_html( $title ); ?></h1>
		<ul class="ssr-grid"><?php array_map( $card, $list ); ?></ul>
	<?php elseif ( in_array( $route, array( 'about', 'contact', 'shipping', 'returns' ), true ) ) :
		$pages = json_decode( (string) file_get_contents( get_template_directory() . '/app/assets/pages.json' ), true );
		$pg    = $pages[ $route ];
		?>
		<h1 class="display sm"><?php echo esc_html( $pg['title'] ); ?></h1>
		<?php foreach ( $pg['paragraphs'] as $para ) : ?><p><?php echo esc_html( $para ); ?></p><?php endforeach; ?>
		<p class="fine">Authoritative version: <?php $canon = preg_replace( '#^https://(www\.)?per7ection\.us#', p7_shop(), $pg['canonical'] ); ?><a href="<?php echo esc_url( $canon ); ?>"><?php echo esc_html( $canon ); ?></a></p>
	<?php elseif ( 'home' === $route || 'showroom' === $route ) : ?>
		<h1 class="display sm">PER7ECTION — Our lifestyles are per7ect</h1>
		<p>Los Angeles streetwear, est. 2024. Premade &amp; ready to ship. Free U.S. shipping.</p>
		<ul class="ssr-grid"><?php array_map( $card, $cat['products'] ); ?></ul>
	<?php else : ?>
		<h1 class="display sm">Page not found</h1>
		<p><a class="btn" href="<?php echo esc_url( p7_url( '/collections/all' ) ); ?>">Shop everything</a></p>
	<?php endif; ?>
	</div>
</main>

<footer class="ftr">
	<div class="ftr__mark"><img src="<?php echo esc_url( p7_asset( 'assets/brand/mark-white.png' ) ); ?>" alt="PER7ECTION" width="56" height="56" loading="lazy"><p>PER<b>7</b>ECTION<br><small>Founded in Los Angeles · Est. 2024</small></p></div>
	<nav aria-label="Shop"><h2>Shop</h2>
		<a href="<?php echo esc_url( p7_url( '/collections/v2-sweatsuits' ) ); ?>" data-link>V2 Sets</a>
		<a href="<?php echo esc_url( p7_url( '/collections/signature-nylon-pieces' ) ); ?>" data-link>Signature Nylon</a>
		<a href="<?php echo esc_url( p7_url( '/collections/all' ) ); ?>" data-link>Everything</a>
		<a href="<?php echo esc_url( p7_url( '/showroom' ) ); ?>" data-link>3D Showroom</a></nav>
	<nav aria-label="Help"><h2>Help</h2>
		<a href="<?php echo esc_url( $shop . '/apps/track123' ); ?>">Track your order</a>
		<a href="<?php echo esc_url( p7_url( '/shipping' ) ); ?>" data-link>Shipping</a>
		<a href="<?php echo esc_url( p7_url( '/returns' ) ); ?>" data-link>Refund policy</a>
		<a href="<?php echo esc_url( p7_url( '/contact' ) ); ?>" data-link>Contact</a>
		<a href="<?php echo esc_url( $shop . '/account' ); ?>">Account</a></nav>
	<nav aria-label="Follow"><h2>Follow</h2>
		<a href="https://www.instagram.com/per7ectionn/" rel="noopener">Instagram @per7ectionn</a>
		<a href="https://www.tiktok.com/@per7ectionn" rel="noopener">TikTok @per7ectionn</a></nav>
	<div class="ftr__legal"><span>© PER7ECTION, Los Angeles, California</span>
		<a href="<?php echo esc_url( $shop . '/policies/privacy-policy' ); ?>">Privacy</a>
		<a href="<?php echo esc_url( $shop . '/policies/terms-of-service' ); ?>">Terms</a>
		<button type="button" class="linkish" id="toggle3d">3D: on</button></div>
</footer>

<nav class="tabbar" aria-label="Mobile">
	<a href="<?php echo esc_url( p7_url( '/' ) ); ?>" data-link data-tab="home"><i aria-hidden="true">◎</i>Home</a>
	<a href="<?php echo esc_url( p7_url( '/collections/all' ) ); ?>" data-link data-tab="shop"><i aria-hidden="true">▦</i>Shop</a>
	<a href="<?php echo esc_url( p7_url( '/showroom' ) ); ?>" data-link data-tab="showroom"><i aria-hidden="true">◇</i>Showroom</a>
	<button type="button" data-tab="bag" id="tabBag"><i aria-hidden="true">◫</i>Bag <span class="count" id="tabCount">0</span></button>
</nav>

<aside class="drawer" id="cart" aria-label="Shopping bag" aria-hidden="true" inert>
	<div class="drawer__scrim" data-close></div>
	<div class="drawer__panel" role="dialog" aria-modal="true" aria-labelledby="cartTitle">
		<header><h2 id="cartTitle">Your bag</h2><button type="button" class="x" data-close aria-label="Close bag">✕</button></header>
		<div class="drawer__body" id="cartBody"></div>
		<footer class="drawer__foot" id="cartFoot"></footer>
	</div>
</aside>
<dialog class="sheet" id="sheet" aria-labelledby="sheetTitle"></dialog>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<?php wp_footer(); ?>
</body>
</html>
