<?php
/**
 * Bathtub Radar, read-only admin screen.
 *
 * The scan runs outside WordPress (python3 scripts/radar/radar.py scan) and its
 * radar.json is imported with `wp bathtub radar-import <file>`. It is stored in a
 * non-autoloaded option, not in uploads, so founder research is never reachable by URL.
 * The screen shows exactly what the scan recorded, including each source's real
 * status. It never contacts investors or competitors.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Radar {

	const OPTION = 'bc_radar_data';
	const CAP    = 'manage_options';
	const STATUS = array(
		'ok'           => 'Live',
		'empty'        => 'No rows yet',
		'blocked'      => 'Blocked',
		'needs_config' => 'Needs setup',
		'robots'       => 'Disallowed',
		'error'        => 'Error',
		'demo'         => 'Demo',
	);

	public static function init(): void {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ), 20 );
	}

	public static function menu(): void {
		add_submenu_page( BC_Admin::SLUG, __( 'Bathtub Radar', 'bathtub-ceos-core' ), __( 'Radar', 'bathtub-ceos-core' ), self::CAP, BC_Admin::SLUG . '-radar', array( __CLASS__, 'render' ) );
	}

	/**
	 * Validate and store a scan. Returns a summary string or WP_Error.
	 *
	 * @param string $json Raw radar.json contents.
	 * @return string|WP_Error
	 */
	public static function import( string $json ) {
		$data = json_decode( $json, true );
		if ( ! is_array( $data ) || 1 !== ( $data['schema'] ?? null ) || ! isset( $data['run'], $data['investors'], $data['signals'], $data['competitors'], $data['market'] ) ) {
			return new WP_Error( 'bc_radar_schema', 'Not a Bathtub Radar file (schema 1).' );
		}
		unset( $data['products'] ); // per-product rows stay in the scan history; the screen needs the summaries.
		update_option( self::OPTION, $data, false );
		$summary = sprintf( '%s scan from %s: %d investor leads, %d funding signals, %d competitors', $data['mode'], $data['generated_at'], count( $data['investors'] ), count( $data['signals'] ), count( $data['competitors'] ) );
		BC_Audit_Log::record( 'radar.imported', 'radar', 0, array( 'mode' => $data['mode'], 'generated_at' => $data['generated_at'] ) );
		return $summary;
	}

	private static function money( $n ): string {
		if ( null === $n || '' === $n ) {
			return '—';
		}
		$n = (float) $n;
		if ( $n >= 1e6 ) {
			return '$' . number_format( $n / 1e6, 1 ) . 'M';
		}
		if ( $n >= 1e3 ) {
			return '$' . number_format( $n / 1e3 ) . 'K';
		}
		return '$' . number_format( $n, floor( $n ) === $n ? 0 : 2 );
	}

	private static function link( $url, string $label ): string {
		$url = is_string( $url ) && 0 === strpos( $url, 'https://' ) ? $url : '';
		return $url ? sprintf( '<a href="%s" target="_blank" rel="noopener noreferrer">%s ↗</a>', esc_url( $url ), esc_html( $label ) ) : esc_html__( 'No source link', 'bathtub-ceos-core' );
	}

	public static function render(): void {
		if ( ! current_user_can( self::CAP ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		$d = get_option( self::OPTION );
		echo '<div class="wrap"><h1>' . esc_html__( 'Bathtub Radar', 'bathtub-ceos-core' ) . '</h1>';
		if ( ! is_array( $d ) ) {
			echo '<p>' . esc_html__( 'No scan imported yet. Run the scan, then import it:', 'bathtub-ceos-core' ) . '</p><pre>npm run radar\nwp bathtub radar-import preview/assets/data/radar.json</pre></div>';
			return;
		}
		$demo = 'demo' === $d['mode'];
		printf( '<p>%s <strong>%s</strong>. %s</p>', esc_html__( 'Snapshot from', 'bathtub-ceos-core' ), esc_html( $d['generated_at'] ), esc_html__( 'Scores are estimates; facts link to their source. The radar never contacts anyone.', 'bathtub-ceos-core' ) );
		if ( $demo ) {
			echo '<div class="notice notice-warning inline"><p><strong>' . esc_html__( 'Demonstration data.', 'bathtub-ceos-core' ) . '</strong> ' . esc_html__( 'Every organisation, filing and price here is fictional.', 'bathtub-ceos-core' ) . '</p></div>';
		}

		echo '<h2>' . esc_html__( 'Sources', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>Source</th><th>Status</th><th>Records</th><th>Message</th></tr></thead><tbody>';
		foreach ( $d['run'] as $r ) {
			printf( '<tr><td>%s</td><td><strong>%s</strong></td><td>%d</td><td>%s%s</td></tr>', esc_html( $r['label'] ), esc_html( self::STATUS[ $r['status'] ] ?? $r['status'] ), (int) $r['count'], esc_html( $r['message'] ), ! empty( $r['how_to'] ) ? '<br><em>' . esc_html( $r['how_to'] ) . '</em>' : '' );
		}
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'Investor leads', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>Lead</th><th>Type</th><th>Stage</th><th>Cheque</th><th>Fit (estimate)</th><th>Flags</th><th>Source</th></tr></thead><tbody>';
		foreach ( $d['investors'] as $i ) {
			printf(
				'<tr><td><strong>%s</strong>%s</td><td>%s</td><td>%s</td><td>%s–%s</td><td><strong>%d</strong>/100</td><td>%s</td><td>%s</td></tr>',
				esc_html( $i['name'] ),
				! empty( $i['warm_intro'] ) ? ' · warm intro' : '',
				esc_html( $i['kind'] ),
				esc_html( implode( ', ', (array) $i['stages'] ) ),
				esc_html( self::money( $i['check_min_usd'] ) ),
				esc_html( self::money( $i['check_max_usd'] ) ),
				(int) $i['fit']['score'],
				esc_html( implode( ' · ', (array) $i['fit']['flags'] ) ),
				self::link( $i['source_url'] ?? null, 'Source' ) // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in link().
			);
		}
		if ( ! $d['investors'] ) {
			echo '<tr><td colspan="7">' . esc_html__( 'No leads yet: add verified rows to scripts/radar/inputs/investors.csv.', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'Funding signals (SEC Form D / C)', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>Company</th><th>Form</th><th>Offered</th><th>Sold</th><th>Filed</th><th>Filing</th></tr></thead><tbody>';
		foreach ( $d['signals'] as $s ) {
			printf( '<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', esc_html( $s['company'] ), esc_html( $s['form'] ), esc_html( self::money( $s['offering_usd'] ?? null ) ), esc_html( self::money( $s['sold_usd'] ?? null ) ), esc_html( $s['filed'] ), self::link( $s['source_url'] ?? null, 'EDGAR' ) ); // phpcs:ignore WordPress.Security.EscapeOutput
		}
		if ( ! $d['signals'] ) {
			echo '<tr><td colspan="6">' . esc_html__( 'No filings yet: see the SEC source status above.', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'Competitors', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>Brand</th><th>Overlap (estimate)</th><th>Products</th><th>On sale</th><th>New · 30d</th><th>Median by category (yours)</th></tr></thead><tbody>';
		foreach ( $d['competitors'] as $c ) {
			$cats = array();
			foreach ( $c['categories'] as $k => $v ) {
				$cats[] = $k . ' ' . self::money( $v['median'] ) . ( null !== $v['ours'] ? ' (' . self::money( $v['ours'] ) . ')' : '' );
			}
			printf( '<tr><td>%s</td><td>%d/100</td><td>%d</td><td>%d%%</td><td>%d</td><td>%s</td></tr>', esc_html( $c['brand'] ), (int) $c['overlap']['score'], (int) $c['skus'], (int) round( $c['on_sale_share'] * 100 ), (int) $c['new_30d'], esc_html( implode( ' · ', $cats ) ) );
		}
		if ( ! $d['competitors'] ) {
			echo '<tr><td colspan="6">' . esc_html__( 'No competitors yet: list domains in scripts/radar/config.json or add rows to inputs/competitors.csv.', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table></div>';
	}
}
