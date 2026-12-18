<?php
/**
 * Search and link-preview tags: one description per page, a branded share
 * image, canonical links on shop archives and breadcrumb structured data.
 *
 * Jetpack prints the Open Graph tags and the Organization/WebSite data; this
 * file feeds it better values instead of printing a second set. Nothing here
 * describes stock, prices or availability: products stay pre-release until
 * the founder approves them.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;

/**
 * The description for the page being viewed (plain text, at most ~160 chars).
 */
function bc_seo_description() {
	static $desc = null;
	if ( null !== $desc ) {
		return $desc;
	}
	$fallback = __( 'BATHTUB CEOs is streetwear for AI entrepreneurs: Drop 001 pre-release designs, an animated series and free CEO tools. Run empires from anywhere.', 'bathtub-ceos' );
	$desc     = '';

	if ( is_front_page() ) {
		$desc = $fallback;
	} elseif ( function_exists( 'is_shop' ) && is_shop() ) {
		$desc = __( 'Shop Drop 001 from BATHTUB CEOs: tees, hoodies, the Signature CEO Bathrobe and the CEO Mode Cap. Pre-release designs for AI entrepreneurs.', 'bathtub-ceos' );
	} elseif ( function_exists( 'is_product_taxonomy' ) && is_product_taxonomy() ) {
		$term = get_queried_object();
		$desc = $term && ! empty( $term->description )
			? $term->description
			/* translators: %s: collection name. */
			: sprintf( __( '%s from BATHTUB CEOs Drop 001: pre-release streetwear for AI entrepreneurs.', 'bathtub-ceos' ), $term ? $term->name : '' );
	} elseif ( function_exists( 'is_product' ) && is_product() ) {
		$product = wc_get_product( get_queried_object_id() );
		$desc    = $product ? $product->get_short_description() : '';
		if ( '' === trim( wp_strip_all_tags( $desc ) ) ) {
			$desc = get_the_excerpt( get_queried_object_id() );
		}
	} elseif ( is_page( 'tools' ) ) {
		$desc = __( 'Free CEO tools from BATHTUB CEOs: build a full fit from Drop 001, switch on CEO Mode and spin a slogan for your next venture.', 'bathtub-ceos' );
	} elseif ( is_singular() ) {
		$post = get_queried_object();
		$desc = has_excerpt( $post ) ? $post->post_excerpt : $post->post_content;
	}

	$desc = trim( preg_replace( '/\s+/', ' ', wp_strip_all_tags( strip_shortcodes( (string) $desc ) ) ) );
	if ( '' === $desc ) {
		$desc = $fallback;
	}
	if ( mb_strlen( $desc ) > 160 ) {
		$desc = rtrim( mb_substr( $desc, 0, 157 ), " ,.;:-" ) . '…';
	}
	return $desc;
}

/**
 * The default link-preview image (1200×630, the live hero design).
 */
function bc_seo_share_image() {
	return array(
		'url'    => BC_THEME_URI . '/assets/img/share/og-default.jpg',
		'width'  => 1200,
		'height' => 630,
		'alt'    => __( 'BATHTUB CEOs: Build an empire. Without leaving the bathtub.', 'bathtub-ceos' ),
	);
}

// Shorter, keyword-first titles for the two main landing pages.
add_filter(
	'document_title_parts',
	static function ( $parts ) {
		if ( is_front_page() ) {
			$parts['title']   = 'BATHTUB CEOs';
			$parts['tagline'] = __( 'Streetwear for AI Entrepreneurs', 'bathtub-ceos' );
			unset( $parts['site'] );
		} elseif ( function_exists( 'is_shop' ) && is_shop() ) {
			$parts['title'] = __( 'Shop Drop 001', 'bathtub-ceos' );
		}
		return $parts;
	}
);

// One meta description per page.
add_action(
	'wp_head',
	static function () {
		printf( "<meta name=\"description\" content=\"%s\">\n", esc_attr( bc_seo_description() ) );
	},
	1
);

// Jetpack's SEO tools must not print a second description.
add_filter(
	'jetpack_seo_meta_tags',
	static function ( $tags ) {
		unset( $tags['description'] );
		return $tags;
	}
);

// Feed the same description and the branded image to Jetpack's Open Graph and X tags.
add_filter(
	'jetpack_open_graph_image_default',
	static function () {
		$img = bc_seo_share_image();
		return $img['url'];
	}
);
add_filter(
	'jetpack_open_graph_tags',
	static function ( $tags ) {
		$desc                       = bc_seo_description();
		$tags['og:description']     = $desc;
		$tags['twitter:description'] = $desc;

		$image   = isset( $tags['og:image'] ) ? (array) $tags['og:image'] : array();
		$current = $image ? (string) reset( $image ) : '';
		$img     = bc_seo_share_image();
		if ( '' === $current || $img['url'] === $current || false !== strpos( $current, 's0.wp.com/i/' ) || false !== strpos( $current, 'blank.jpg' ) ) {
			$tags['og:image']        = $img['url'];
			$tags['og:image:width']  = $img['width'];
			$tags['og:image:height'] = $img['height'];
			$tags['og:image:alt']    = $img['alt'];
			$current                 = $img['url'];
		}
		$tags['twitter:image'] = $current;
		$tags['twitter:card']  = 'summary_large_image';

		$title                      = wp_get_document_title();
		$tags['og:title']           = $title;
		$tags['twitter:text:title'] = $title;
		return $tags;
	}
);

// WordPress prints canonical links on single pages only; add them to shop archives.
add_action(
	'wp_head',
	static function () {
		if ( ! function_exists( 'is_shop' ) || ! ( is_shop() || is_product_taxonomy() ) ) {
			return;
		}
		$url = is_shop() ? wc_get_page_permalink( 'shop' ) : get_term_link( get_queried_object() );
		if ( is_wp_error( $url ) || ! $url ) {
			return;
		}
		$paged = (int) get_query_var( 'paged' );
		if ( $paged > 1 ) {
			$url = trailingslashit( $url ) . user_trailingslashit( 'page/' . $paged, 'paged' );
		}
		printf( "<link rel=\"canonical\" href=\"%s\">\n", esc_url( $url ) );
	},
	2
);

// Breadcrumb structured data on shop, collection, product and content pages.
add_action(
	'wp_head',
	static function () {
		if ( is_front_page() || is_404() || is_search() ) {
			return;
		}
		$crumbs = array( array( 'BATHTUB CEOs', home_url( '/' ) ) );
		$is_wc  = function_exists( 'is_woocommerce' );
		if ( $is_wc && ( is_shop() || is_product_taxonomy() || is_product() ) ) {
			$crumbs[] = array( __( 'Shop', 'bathtub-ceos' ), wc_get_page_permalink( 'shop' ) );
			if ( is_product_taxonomy() ) {
				$crumbs[] = array( single_term_title( '', false ), get_term_link( get_queried_object() ) );
			} elseif ( is_product() ) {
				if ( 'publish' !== get_post_status( get_queried_object_id() ) ) {
					return; // Draft previews are noindexed; no structured data for them.
				}
				$crumbs[] = array( get_the_title( get_queried_object_id() ), get_permalink( get_queried_object_id() ) );
			}
		} elseif ( is_page() ) {
			$crumbs[] = array( get_the_title( get_queried_object_id() ), get_permalink( get_queried_object_id() ) );
		} else {
			return;
		}
		$items = array();
		foreach ( $crumbs as $i => $c ) {
			if ( is_wp_error( $c[1] ) ) {
				return;
			}
			$items[] = array(
				'@type'    => 'ListItem',
				'position' => $i + 1,
				'name'     => wp_strip_all_tags( $c[0] ),
				'item'     => $c[1],
			);
		}
		echo '<script type="application/ld+json">' . wp_json_encode(
			array(
				'@context'        => 'https://schema.org',
				'@type'           => 'BreadcrumbList',
				'itemListElement' => $items,
			)
		) . "</script>\n";
	},
	3
);

/**
 * /about/ still holds WordPress's sample page; the real About section is on
 * the home page. Send visitors and crawlers there until a real page is written.
 */
add_action(
	'template_redirect',
	static function () {
		if ( ! is_page( 'about' ) ) {
			return;
		}
		$post = get_queried_object();
		if ( $post && false !== strpos( $post->post_content, 'This is an example of a page' ) ) {
			wp_safe_redirect( home_url( '/#about' ), 302 );
			exit;
		}
	}
);
