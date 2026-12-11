<?php
/**
 * [roh_passport] shortcode and roh/passport dynamic block.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', 'roh_passport_register_render' );

/**
 * Register shortcode, block and assets.
 */
function roh_passport_register_render(): void {
	add_shortcode( 'roh_passport', 'roh_passport_render' );
	wp_register_style( 'roh-passport', ROH_PASSPORT_URL . 'assets/passport.css', array(), ROH_PASSPORT_VERSION );
	wp_register_script( 'roh-passport', ROH_PASSPORT_URL . 'assets/passport.js', array(), ROH_PASSPORT_VERSION, true );
	if ( function_exists( 'register_block_type' ) ) {
		// Dynamic, server-rendered block. Insert via the code editor as <!-- wp:roh/passport /-->
		// or use the shortcode; no editor bundle is shipped.
		register_block_type(
			'roh/passport',
			array(
				'api_version'     => 3,
				'title'           => 'ROH Expedition Passport',
				'category'        => 'widgets',
				'render_callback' => static fn() => roh_passport_render(),
				'supports'        => array( 'html' => false ),
			)
		);
	}
}

/**
 * Equirectangular projection into a 720x360 viewBox.
 *
 * @return array{0:float,1:float}
 */
function roh_passport_project( float $lat, float $lng ): array {
	return array( round( ( $lng + 180 ) * 2, 1 ), round( ( 90 - $lat ) * 2, 1 ) );
}

/**
 * Very coarse continent outlines (lng, lat) for the illustrated map.
 */
function roh_passport_map_shapes(): array {
	return array(
		array( -168, 66, -140, 70, -95, 72, -80, 63, -60, 55, -53, 47, -70, 43, -76, 35, -81, 25, -97, 26, -105, 20, -95, 16, -83, 9, -78, 8, -92, 15, -106, 23, -117, 32, -124, 40, -125, 49, -135, 58, -150, 60, -165, 60 ),
		array( -55, 60, -45, 60, -20, 70, -25, 82, -60, 82, -70, 76 ),
		array( -80, 10, -62, 11, -50, 0, -35, -6, -40, -20, -48, -28, -58, -38, -65, -55, -72, -50, -75, -40, -71, -18, -81, -6 ),
		array( -10, 36, -9, 44, -2, 48, -5, 58, 5, 62, 10, 71, 30, 71, 40, 66, 45, 55, 40, 45, 28, 41, 20, 40, 15, 38, 8, 44, 3, 43 ),
		array( -6, 50, 2, 51, -3, 59, -8, 55 ),
		array( -17, 15, -17, 21, -10, 30, -5, 36, 10, 37, 20, 32, 32, 31, 35, 28, 43, 12, 51, 12, 40, -15, 35, -25, 20, -35, 15, -28, 12, -15, 9, -1, 8, 4, -5, 5, -12, 8 ),
		array( 28, 41, 40, 45, 45, 55, 40, 66, 60, 70, 80, 73, 110, 77, 140, 72, 170, 70, 180, 66, 160, 60, 143, 52, 135, 43, 127, 38, 122, 31, 120, 23, 110, 20, 106, 10, 100, 13, 98, 8, 93, 20, 88, 22, 80, 15, 77, 8, 72, 20, 67, 25, 57, 25, 52, 27, 48, 30, 56, 24, 59, 22, 52, 16, 43, 13, 35, 28, 35, 36 ),
		array( 130, 31, 135, 34, 140, 36, 142, 40, 141, 45, 139, 41, 136, 36, 131, 34 ),
		array( 95, 5, 105, -6, 120, -9, 140, -8, 150, -6, 130, -2, 118, 2, 105, 2 ),
		array( 113, -22, 122, -18, 131, -12, 137, -12, 142, -11, 146, -19, 153, -26, 150, -37, 141, -38, 131, -31, 115, -34 ),
		array( 166, -46, 174, -41, 178, -38, 172, -34, 168, -44 ),
	);
}

/**
 * SVG map with expedition pins.
 *
 * @param array $pins List of {expedition_id,title,lat,lng,collected}.
 */
function roh_passport_render_map( array $pins ): string {
	$out  = '<svg class="roh-pp-map" viewBox="0 0 720 360" role="img" aria-labelledby="roh-pp-map-title"><title id="roh-pp-map-title">Passport map of expedition locations (provisional)</title>';
	$out .= '<rect width="720" height="360" class="roh-pp-sea"/>';
	for ( $lng = -150; $lng <= 150; $lng += 30 ) {
		$x    = ( $lng + 180 ) * 2;
		$out .= '<line class="roh-pp-grid" x1="' . $x . '" y1="0" x2="' . $x . '" y2="360"/>';
	}
	for ( $lat = -60; $lat <= 60; $lat += 30 ) {
		$y    = ( 90 - $lat ) * 2;
		$out .= '<line class="roh-pp-grid" x1="0" y1="' . $y . '" x2="720" y2="' . $y . '"/>';
	}
	foreach ( roh_passport_map_shapes() as $shape ) {
		$pts = array();
		for ( $i = 0, $n = count( $shape ); $i < $n; $i += 2 ) {
			list( $x, $y ) = roh_passport_project( (float) $shape[ $i + 1 ], (float) $shape[ $i ] );
			$pts[]         = $x . ',' . $y;
		}
		$out .= '<polygon class="roh-pp-land" points="' . esc_attr( implode( ' ', $pts ) ) . '"/>';
	}
	foreach ( $pins as $pin ) {
		list( $x, $y ) = roh_passport_project( (float) $pin['lat'], (float) $pin['lng'] );
		$cls           = $pin['collected'] ? 'roh-pp-pin is-collected' : 'roh-pp-pin';
		$label         = $pin['title'] . ( $pin['collected'] ? ' — stamped' : ' — not yet stamped' ) . ' (location provisional)';
		$out          .= '<g class="' . esc_attr( $cls ) . '"><title>' . esc_html( $label ) . '</title>'
			. '<circle cx="' . esc_attr( $x ) . '" cy="' . esc_attr( $y ) . '" r="' . ( $pin['collected'] ? 6 : 4 ) . '"/>'
			. '<text x="' . esc_attr( $x + 8 ) . '" y="' . esc_attr( $y + 4 ) . '">' . esc_html( $pin['expedition_id'] ) . '</text></g>';
	}
	$out .= '</svg>';
	return $out;
}

/**
 * Render the passport.
 */
function roh_passport_render(): string {
	wp_enqueue_style( 'roh-passport' );
	wp_enqueue_script( 'roh-passport' );
	wp_localize_script(
		'roh-passport',
		'ROHPassport',
		array(
			'root'  => esc_url_raw( rest_url( 'roh/v1/passport/' ) ),
			'nonce' => is_user_logged_in() ? wp_create_nonce( 'wp_rest' ) : '',
		)
	);

	$uid  = get_current_user_id();
	$html = '<section class="roh-passport" data-roh-passport>';
	$html .= '<header class="roh-pp-cover"><span class="roh-pp-eyebrow">RELICS OF HUMANITY</span><h2>THE ROH EXPEDITION PASSPORT</h2><p>Free to join. No purchase needed to sign up, vote or read our research.</p></header>';

	if ( ! $uid ) {
		$pins = array();
		foreach ( roh_passport_expeditions() as $id => $exp ) {
			if ( isset( $exp['lat'], $exp['lng'] ) ) {
				$pins[] = array( 'expedition_id' => (string) $id, 'title' => (string) ( $exp['title'] ?? $id ), 'lat' => $exp['lat'], 'lng' => $exp['lng'], 'collected' => false );
			}
		}
		$html .= '<div class="roh-pp-page">' . roh_passport_render_map( $pins ) . '</div>';
		$html .= roh_passport_render_signup_form();
		$html .= '<p class="roh-pp-login"><a href="' . esc_url( wp_login_url( get_permalink() ?: home_url( '/' ) ) ) . '">Log in</a> to see your stamps.</p>';
		$html .= '<p class="roh-pp-disclaimer">' . esc_html( ROH_PASSPORT_DISCLAIMER ) . '</p></section>';
		return $html;
	}

	$data      = roh_passport_payload( $uid );
	$collected = $data['collections'];
	$level     = $data['level'];
	$number    = 'ROH-' . strtoupper( substr( hash_hmac( 'sha256', (string) $uid, wp_salt( 'auth' ) ), 0, 8 ) );

	$html .= '<div class="roh-pp-page roh-pp-identity"><dl><dt>Passport No.</dt><dd>' . esc_html( $number ) . '</dd><dt>Level</dt><dd class="roh-pp-level">' . esc_html( $level['label'] ) . '</dd><dt>Collections stamped</dt><dd>' . (int) $level['collections'] . '</dd></dl>';
	if ( $level['next'] ) {
		$html .= '<p class="roh-pp-next">' . esc_html( sprintf( '%d more collection(s) to reach %s.', $level['next']['remaining'], $level['next']['label'] ) ) . '</p>';
	}
	$html .= '<ol class="roh-pp-levels">';
	foreach ( array_reverse( $data['levels'] ) as $def ) {
		$html .= '<li class="' . ( $level['collections'] >= (int) $def['min'] ? 'is-reached' : '' ) . '">' . esc_html( $def['label'] ) . ' <small>' . (int) $def['min'] . '+</small></li>';
	}
	$html .= '</ol></div>';

	// Stamp grid: one slot per expedition.
	$html .= '<div class="roh-pp-page"><h3>Stamps</h3><ul class="roh-pp-stamps">';
	foreach ( roh_passport_expeditions() as $id => $exp ) {
		$id   = (string) $id;
		$has  = in_array( $id, $collected, true );
		$rot  = ( crc32( $id ) % 21 ) - 10;
		$ink  = ( ! empty( $exp['palette'][0] ) && preg_match( '/^#[0-9A-Fa-f]{6}$/', $exp['palette'][0] ) ) ? $exp['palette'][0] : '#B73C2B';
		$html .= '<li class="roh-pp-slot' . ( $has ? ' is-stamped' : '' ) . '">';
		if ( $has ) {
			$html .= '<div class="roh-pp-stamp" style="--roh-ink:' . esc_attr( $ink ) . ';transform:rotate(' . (int) $rot . 'deg)"><span class="roh-pp-stamp-no">' . esc_html( $id ) . '</span><strong>' . esc_html( roh_passport_stamp_name( $id ) ) . '</strong><span>' . esc_html( $exp['title'] ?? '' ) . '</span></div>';
		} else {
			$html .= '<div class="roh-pp-empty"><span>' . esc_html( $id ) . '</span><small>' . esc_html( $exp['title'] ?? '' ) . '</small><em>Not yet stamped</em></div>';
		}
		$html .= '</li>';
	}
	$html .= '</ul>';
	if ( $data['badges'] ) {
		$html .= '<h3>Badges</h3><ul class="roh-pp-badges">';
		foreach ( $data['badges'] as $b ) {
			$html .= '<li title="' . esc_attr( $b['description'] ) . '">' . esc_html( $b['label'] ) . '</li>';
		}
		$html .= '</ul>';
	}
	$html .= '</div>';

	$html .= '<div class="roh-pp-page"><h3>Passport map</h3>' . roh_passport_render_map( $data['map'] ) . '<p class="roh-pp-note">Provisional — pending cultural research review. Pins mark proposed expedition regions, not confirmed filming locations.</p></div>';

	// Votes.
	$proposals = roh_passport_get_proposals();
	if ( $proposals['open'] ) {
		$mine  = $data['votes'][ $proposals['round'] ] ?? '';
		$html .= '<div class="roh-pp-page"><h3>Vote on future expeditions</h3><p class="roh-pp-note">Free. One vote per round. A vote is a suggestion, not a commitment.</p><ul class="roh-pp-proposals">';
		foreach ( $proposals['proposals'] as $p ) {
			$html .= '<li><strong>' . esc_html( $p['title'] ) . '</strong> <span>' . esc_html( $p['summary'] ) . '</span> ';
			if ( $mine ) {
				$html .= $mine === $p['key'] ? '<em>Your vote</em>' : '';
			} else {
				$html .= '<button type="button" data-roh-vote="' . esc_attr( $p['key'] ) . '">Vote</button>';
			}
			$html .= '</li>';
		}
		$html .= '</ul><p class="roh-pp-status" aria-live="polite"></p></div>';
	}

	// Milestone notification preferences.
	$prefs = $data['preferences'];
	$html .= '<form class="roh-pp-page roh-pp-prefs" data-roh-prefs><h3>Notification preferences</h3>';
	$html .= '<label><input type="checkbox" name="expedition_updates" value="1"' . checked( $prefs['expedition_updates'], true, false ) . '> Expedition updates</label>';
	$html .= '<label><input type="checkbox" name="documentary_releases" value="1"' . checked( $prefs['documentary_releases'], true, false ) . '> Documentary releases</label>';
	$html .= '<fieldset><legend>Notify me when these expeditions reach a milestone</legend>';
	foreach ( roh_passport_expeditions() as $id => $exp ) {
		$html .= '<label><input type="checkbox" name="milestone_expeditions[]" value="' . esc_attr( (string) $id ) . '"' . checked( in_array( (string) $id, $prefs['milestone_expeditions'], true ), true, false ) . '> ' . esc_html( $id . ' ' . ( $exp['title'] ?? '' ) ) . '</label>';
	}
	$html .= '</fieldset><button type="submit">Save preferences</button><p class="roh-pp-status" aria-live="polite"></p></form>';

	$html .= '<p class="roh-pp-disclaimer">' . esc_html( ROH_PASSPORT_DISCLAIMER ) . '</p></section>';
	return $html;
}

/**
 * Public signup form.
 */
function roh_passport_render_signup_form(): string {
	return '<form class="roh-pp-page roh-pp-signup" data-roh-signup novalidate>'
		. '<h3>Get your free passport</h3>'
		. '<label>E-mail <input type="email" name="email" required autocomplete="email"></label>'
		. '<label class="roh-pp-hp" aria-hidden="true">Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label>'
		. '<label><input type="checkbox" name="expedition_updates" value="1"> E-mail me expedition updates</label>'
		. '<label><input type="checkbox" name="documentary_releases" value="1"> E-mail me documentary releases</label>'
		. '<p class="roh-pp-note">We will send one confirmation e-mail. Nothing else is sent until you confirm. Unsubscribe anytime.</p>'
		. '<button type="submit">Sign up — free</button><p class="roh-pp-status" aria-live="polite"></p></form>';
}
