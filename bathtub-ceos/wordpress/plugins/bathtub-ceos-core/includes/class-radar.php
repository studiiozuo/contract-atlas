<?php
/**
 * Bathtub Radar, read-only admin screen.
 *
 * The scan runs outside WordPress (python3 scripts/radar/radar.py scan) and its
 * radar.json is imported with `wp bathtub radar-import <file>`. It is stored in a
 * non-autoloaded option, not in uploads, so founder research is never reachable by URL.
 * The screen shows exactly what the scan recorded, including each source's real
 * status. It never contacts investors or other brands.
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
		if ( ! is_array( $data ) || 2 !== ( $data['schema'] ?? null ) || ! isset( $data['run'], $data['investors'], $data['funds'], $data['similar'] ) ) {
			return new WP_Error( 'bc_radar_schema', 'Not a Bathtub Radar file (schema 2).' );
		}
		update_option( self::OPTION, $data, false );
		$summary = sprintf( '%s scan from %s: %d scored leads, %d new venture funds, %d similar services', $data['mode'], $data['generated_at'], count( $data['investors'] ), count( $data['funds'] ), count( $data['similar'] ) );
		BC_Audit_Log::record( 'radar.imported', 'radar', 0, array( 'mode' => $data['mode'], 'generated_at' => $data['generated_at'] ) );
		return $summary;
	}

	/**
	 * Compact summary for the founder-only Radar tab on the home page.
	 * Only administrators reach it (the theme wraps the tab in a capability check).
	 *
	 * @return array|null
	 */
	public static function summary() {
		if ( ! current_user_can( self::CAP ) ) {
			return null;
		}
		$d = get_option( self::OPTION );
		if ( ! is_array( $d ) || 2 !== ( $d['schema'] ?? null ) ) {
			return null;
		}
		$days    = (int) ( $d['method']['fund_days'] ?? 60 );
		$base    = strtotime( substr( (string) $d['generated_at'], 0, 10 ) );
		$funds   = array_values( array_filter( (array) $d['funds'], static fn( $f ) => empty( $f['spv'] ) ) );
		$similar = (array) $d['similar'];
		$newest  = static function ( array $list ): array {
			$rows = array();
			foreach ( $list as $r ) {
				$rows[] = array(
					'kind'  => 'fund' === ( $r['kind'] ?? '' ) ? 'fund' : 'similar',
					'name'  => (string) $r['name'],
					'filed' => (string) ( $r['filed'] ?? '' ),
					'usd'   => isset( $r['offering_usd'] ) ? (float) $r['offering_usd'] : null,
				);
			}
			usort( $rows, static fn( $a, $b ) => strcmp( $b['filed'], $a['filed'] ) );
			return array_slice( $rows, 0, 2 );
		};
		$latest  = array_merge( $newest( $funds ), $newest( $similar ) );
		$blips = array();
		foreach ( array_slice( $funds, 0, 16 ) as $f ) {
			$age     = $base && ! empty( $f['filed'] ) ? max( 0, ( $base - strtotime( $f['filed'] ) ) / DAY_IN_SECONDS ) : $days;
			$blips[] = array( 'k' => 'fund', 'c' => max( 0, 1 - $age / max( 1, $days ) ), 'n' => (string) $f['name'] );
		}
		foreach ( array_slice( $similar, 0, 16 ) as $m ) {
			$blips[] = array( 'k' => 'sim', 'c' => ( (int) ( $m['similarity']['score'] ?? 0 ) ) / 100, 'n' => (string) $m['name'] );
		}
		return array(
			'mode'         => (string) $d['mode'],
			'generated_at' => (string) $d['generated_at'],
			'fund_days'    => $days,
			'funds'        => count( $funds ),
			'funds_usd'    => array_sum( array_map( static fn( $f ) => (float) ( $f['offering_usd'] ?? 0 ), $funds ) ),
			'similar'      => count( $similar ),
			'new'          => count( (array) ( $d['new'] ?? array() ) ),
			'latest'       => $latest,
			'blips'        => $blips,
		);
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
			echo '<div class="notice notice-warning inline"><p><strong>' . esc_html__( 'Demonstration data.', 'bathtub-ceos-core' ) . '</strong> ' . esc_html__( 'Every organisation and filing here is fictional.', 'bathtub-ceos-core' ) . '</p></div>';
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
			echo '<tr><td colspan="7">' . esc_html__( 'No scored leads yet: add verified rows to scripts/radar/inputs/investors.csv.', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'New venture funds (SEC Form D)', 'bathtub-ceos-core' ) . '</h2><p>' . esc_html__( 'Unscored: a Form D does not say what a fund invests in. Check each fund before adding it to investors.csv.', 'bathtub-ceos-core' ) . '</p><table class="widefat striped"><thead><tr><th>Fund</th><th>Type</th><th>Target</th><th>Closed</th><th>State</th><th>Filed</th><th>Filing</th></tr></thead><tbody>';
		foreach ( $d['funds'] as $f ) {
			printf( '<tr><td>%s%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', esc_html( $f['name'] ), ! empty( $f['new'] ) ? ' · <strong>new</strong>' : '', ! empty( $f['spv'] ) ? 'Single-deal SPV' : 'Venture fund', esc_html( self::money( $f['offering_usd'] ?? null ) ), esc_html( self::money( $f['sold_usd'] ?? null ) ), esc_html( $f['state'] ?? '' ), esc_html( $f['filed'] ?? '' ), self::link( $f['source_url'] ?? null, 'EDGAR' ) ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in link().
		}
		if ( ! $d['funds'] ) {
			echo '<tr><td colspan="7">' . esc_html__( 'No new fund filings: see the SEC source status above.', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'Similar services', 'bathtub-ceos-core' ) . '</h2><table class="widefat striped"><thead><tr><th>Brand</th><th>Channel</th><th>Similarity (estimate)</th><th>Matched</th><th>Raising</th><th>Date</th><th>Links</th></tr></thead><tbody>';
		foreach ( $d['similar'] as $s ) {
			$links = trim( ( ! empty( $s['website'] ) ? self::link( $s['website'], (string) wp_parse_url( $s['website'], PHP_URL_HOST ) ) . ' ' : '' ) . ( 'manual' !== ( $s['source'] ?? '' ) && ! empty( $s['source_url'] ) ? self::link( $s['source_url'], 'EDGAR' ) : '' ) );
			printf( '<tr><td>%s%s%s</td><td>%s</td><td><strong>%d</strong>/100</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', esc_html( $s['name'] ), ! empty( $s['new'] ) ? ' · <strong>new</strong>' : '', ! empty( $s['what'] ) ? '<br><em>' . esc_html( $s['what'] ) . '</em>' : '', esc_html( $s['channel'] ?? '' ), (int) ( $s['similarity']['score'] ?? 0 ), esc_html( implode( ', ', (array) ( $s['similarity']['matched'] ?? array() ) ) ), esc_html( self::money( $s['offering_usd'] ?? null ) ), esc_html( $s['filed'] ?? '' ), $links ? $links : '—' ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in link().
		}
		if ( ! $d['similar'] ) {
			echo '<tr><td colspan="7">' . esc_html__( 'No similar services yet: add any you spot to scripts/radar/inputs/similar.csv.', 'bathtub-ceos-core' ) . '</td></tr>';
		}
		echo '</tbody></table></div>';
	}
}
