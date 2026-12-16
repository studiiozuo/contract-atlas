<?php
/**
 * Sitemap provider listing every enabled environment URL.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** Environments sitemap. */
class Zuo_Sitemap_Provider extends WP_Sitemaps_Provider {
	/** Constructor. */
	public function __construct() {
		$this->name        = 'zuo';
		$this->object_type = 'zuo';
	}

	/**
	 * URL list.
	 *
	 * @param int    $page_num Page.
	 * @param string $object_subtype Unused.
	 */
	public function get_url_list( $page_num, $object_subtype = '' ) {
		$urls = array();
		foreach ( zuo_enabled_environments() as $env ) {
			$urls[] = array( 'loc' => $env['url'] );
		}
		return $urls;
	}

	/**
	 * Pages.
	 *
	 * @param string $object_subtype Unused.
	 */
	public function get_max_num_pages( $object_subtype = '' ) {
		return 1;
	}
}
