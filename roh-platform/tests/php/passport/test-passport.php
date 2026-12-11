<?php
/**
 * roh-passport tests (plain PHP; run: php tests/php/passport/test-passport.php [/path/to/wordpress]).
 * WordPress root from argv[1] or env ROH_WP_PATH. Cleans up its own users, stamps, signups and transients.
 */

$wp_path = $argv[1] ?? ( getenv( 'ROH_WP_PATH' ) ?: '/tmp/claude-0/s/544431445990/scratchpad/wp' );
$wp_path = rtrim( preg_replace( '#/wp-load\.php$#', '', $wp_path ), '/' );
if ( ! file_exists( $wp_path . '/wp-load.php' ) ) {
	fwrite( STDERR, "WordPress not found at {$wp_path} (set ROH_WP_PATH)\n" );
	exit( 2 );
}
$_SERVER['REMOTE_ADDR'] = '203.0.113.' . random_int( 1, 250 );
require $wp_path . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once dirname( __DIR__ ) . '/lib/assert.php';

if ( ! is_plugin_active( 'roh-passport/roh-passport.php' ) ) {
	$r = activate_plugin( 'roh-passport/roh-passport.php' );
	if ( is_wp_error( $r ) ) {
		fwrite( STDERR, 'Activation failed: ' . $r->get_error_message() . "\n" );
		exit( 1 );
	}
}
if ( ! did_action( 'roh_passport_test_bootstrapped' ) && ! shortcode_exists( 'roh_passport' ) ) {
	// Activated in this request after `init` already fired: run our init callbacks once.
	roh_passport_register_signup_cpt();
	roh_passport_register_render();
}

global $wpdb;
$table   = roh_passport_table();
$created = array( 'users' => array(), 'orders' => array( 990001, 990002, 990003, 990004, 990005, 990006 ), 'signups' => array() );
$sent    = array();
add_filter(
	'pre_wp_mail',
	static function ( $null, $atts ) use ( &$sent ) {
		$sent[] = $atts;
		return true; // Never send mail during tests.
	},
	10,
	2
);

$uid = wp_insert_user(
	array(
		'user_login' => 'roh_pp_test_' . wp_generate_password( 6, false ),
		'user_email' => 'pp-test-' . wp_generate_password( 6, false ) . '@example.test',
		'user_pass'  => wp_generate_password(),
		'role'       => 'subscriber',
	)
);
$created['users'][] = $uid;

echo "roh-passport\n";

roh_test(
	'migration creates stamps table and records schema version',
	function () use ( $wpdb, $table ) {
		roh_assert_same( 0, (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table}" ) * 0, 'table queryable' );
		roh_assert( '' === $wpdb->last_error, 'no error querying table: ' . $wpdb->last_error );
		roh_assert( (int) get_option( 'roh_passport_db_version' ) >= 1, 'db version option' );
	}
);

roh_test(
	'roh_order_settled awards one stamp per expedition, idempotent on replay',
	function () use ( $wpdb, $table, $uid ) {
		do_action( 'roh_order_settled', 990001, array( '001', '002', '001' ), $uid, 'hash-x' );
		do_action( 'roh_order_settled', 990001, array( '001', '002' ), $uid, 'hash-x' );
		$n = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE source_order_id = %d", 990001 ) );
		roh_assert_same( 2, $n, 'stamp rows' );
		$names = wp_list_pluck( roh_passport_payload( $uid )['stamps'], 'stamp' );
		roh_assert( in_array( 'PORCELAIN KEEPER', $names, true ) && in_array( 'THREAD KEEPER', $names, true ), 'stamp names' );
	}
);

roh_test(
	'stamp names: fixed for 001-004 and "{TITLE} KEEPER" default otherwise',
	function () {
		roh_assert_same( 'HERITAGE CHEF', roh_passport_stamp_name( '003' ) );
		roh_assert_same( 'MEMORY WEAVER', roh_passport_stamp_name( '004' ) );
		roh_assert_same( 'EXPEDITION 099 KEEPER', roh_passport_stamp_name( '099' ) );
	}
);

roh_test(
	'level thresholds by distinct collections: 0,1,3,5,10',
	function () {
		roh_assert_same( 'passport-holder', roh_passport_level_for_count( 0 )['key'] );
		roh_assert_same( 'EXPLORER', roh_passport_level_for_count( 1 )['label'] );
		roh_assert_same( 'EXPLORER', roh_passport_level_for_count( 2 )['label'] );
		roh_assert_same( 'COLLECTOR', roh_passport_level_for_count( 3 )['label'] );
		roh_assert_same( 'COLLECTOR', roh_passport_level_for_count( 4 )['label'] );
		roh_assert_same( 'HERITAGE KEEPER', roh_passport_level_for_count( 5 )['label'] );
		roh_assert_same( 'ARCHIVIST', roh_passport_level_for_count( 10 )['label'] );
		roh_assert_same( 2, roh_passport_level_for_count( 1 )['next']['remaining'] );
	}
);

roh_test(
	'user level counts DISTINCT collections (two orders same expedition = 1)',
	function () use ( $uid ) {
		do_action( 'roh_order_settled', 990002, array( '001' ), $uid, 'hash-x' );
		roh_assert_same( 2, count( roh_passport_collected_expeditions( $uid ) ) );
		roh_assert_same( 'EXPLORER', roh_passport_user_level( $uid )['label'] );
		do_action( 'roh_order_settled', 990003, array( '003' ), $uid, 'hash-x' );
		roh_assert_same( 'COLLECTOR', roh_passport_user_level( $uid )['label'] );
	}
);

roh_test(
	'roh_order_fully_reversed revokes only that order\'s stamps; level drops',
	function () use ( $wpdb, $table, $uid ) {
		do_action( 'roh_order_fully_reversed', 990003, array( '003' ), $uid );
		roh_assert_same( 'revoked', $wpdb->get_var( $wpdb->prepare( "SELECT status FROM {$table} WHERE source_order_id = %d", 990003 ) ) );
		roh_assert( null !== $wpdb->get_var( $wpdb->prepare( "SELECT revoked_at FROM {$table} WHERE source_order_id = %d", 990003 ) ), 'revoked_at set' );
		roh_assert_same( 'EXPLORER', roh_passport_user_level( $uid )['label'] );
		// Replay of settle after reversal must not resurrect it, nor duplicate.
		do_action( 'roh_order_settled', 990003, array( '003' ), $uid, 'hash-x' );
		roh_assert_same( 1, (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE source_order_id = %d", 990003 ) ) );
		roh_assert_same( 'revoked', $wpdb->get_var( $wpdb->prepare( "SELECT status FROM {$table} WHERE source_order_id = %d", 990003 ) ) );
		// Revoking 990002 (001 duplicate) keeps 001 via order 990001.
		do_action( 'roh_order_fully_reversed', 990002, array( '001' ), $uid );
		roh_assert( in_array( '001', roh_passport_collected_expeditions( $uid ), true ), '001 still collected' );
	}
);

roh_test(
	'collection-complete badge only when all 5 product types reported via filter',
	function () use ( $uid ) {
		$cb = static fn( $types, $user, $exp ) => '001' === $exp ? array( 'TEE', 'HOOD', 'PANT', 'SET', 'FULL' ) : array( 'TEE' );
		add_filter( 'roh_passport_purchased_product_types', $cb, 10, 3 );
		$keys = wp_list_pluck( roh_passport_user_badges( $uid ), 'key' );
		remove_filter( 'roh_passport_purchased_product_types', $cb, 10 );
		roh_assert( in_array( 'collection-complete-001', $keys, true ), 'badge 001' );
		roh_assert( ! in_array( 'collection-complete-002', $keys, true ), 'no badge 002' );
		roh_assert( ! in_array( 'documentary-supporter', $keys, true ), 'no documentary badge without released documentary' );
	}
);

roh_test(
	'signup stores only a hashed token; confirm applies consents',
	function () use ( &$created, &$sent ) {
		$email = 'signup-' . wp_generate_password( 6, false ) . '@example.test';
		$res   = roh_passport_create_signup( $email, array( 'expedition_updates' => true ) );
		roh_assert( is_array( $res ), 'signup ok' );
		$created['signups'][] = $res['signup_id'];
		$all_meta = get_post_meta( $res['signup_id'] );
		foreach ( $all_meta as $k => $vals ) {
			foreach ( $vals as $v ) {
				roh_assert( false === strpos( (string) $v, $res['token'] ), "plaintext token found in meta {$k}" );
			}
		}
		roh_assert_same( roh_passport_token_hash( $res['token'] ), get_post_meta( $res['signup_id'], '_roh_pp_token_hash', true ) );
		roh_assert( false === strpos( get_post( $res['signup_id'] )->post_title, '@' ), 'title is a hash, not the address' );
		roh_assert_same( false, ( get_post_meta( $res['signup_id'], '_roh_pp_consents', true ) )['expedition_updates'], 'consent pending until confirm' );
		roh_assert( count( $sent ) >= 1, 'confirmation mail dispatched via wp_mail' );
		roh_assert( is_wp_error( roh_passport_confirm_signup( $res['signup_id'], str_repeat( 'a', 64 ) ) ), 'bad token rejected' );
		roh_assert_same( true, roh_passport_confirm_signup( $res['signup_id'], $res['token'] ) );
		roh_assert_same( true, ( get_post_meta( $res['signup_id'], '_roh_pp_consents', true ) )['expedition_updates'] );
		roh_assert_same( '', get_post_meta( $res['signup_id'], '_roh_pp_token_hash', true ), 'token hash removed after use' );
		roh_assert( is_wp_error( roh_passport_confirm_signup( $res['signup_id'], $res['token'] ) ), 'token single-use' );
	}
);

roh_test(
	'REST: anonymous denied on /me, /vote, /preferences; public signup returns no PII',
	function () use ( &$created ) {
		wp_set_current_user( 0 );
		foreach ( array( array( 'GET', '/roh/v1/passport/me' ), array( 'POST', '/roh/v1/passport/vote' ), array( 'POST', '/roh/v1/passport/preferences' ) ) as $r ) {
			$req = new WP_REST_Request( $r[0], $r[1] );
			if ( 'POST' === $r[0] ) {
				$req->set_param( 'proposal', 'x' );
			}
			$status = rest_do_request( $req )->get_status();
			roh_assert_same( 401, $status, $r[1] );
		}
		$email = 'rest-' . wp_generate_password( 6, false ) . '@example.test';
		$req   = new WP_REST_Request( 'POST', '/roh/v1/passport/signup' );
		$req->set_param( 'email', $email );
		$req->set_param( 'expedition_updates', true );
		$res = rest_do_request( $req );
		roh_assert_same( 200, $res->get_status() );
		$json = wp_json_encode( $res->get_data() );
		roh_assert( false === strpos( $json, $email ) && false === strpos( $json, 'token' ), 'no PII/token in response' );
		$created['signups'][] = roh_passport_find_signup( roh_passport_email_hash( $email ) );
		$bad = new WP_REST_Request( 'POST', '/roh/v1/passport/signup' );
		$bad->set_param( 'email', 'not-an-email' );
		roh_assert_same( 400, rest_do_request( $bad )->get_status() );
		$pub = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/passport/proposals' ) );
		roh_assert_same( 200, $pub->get_status() );
	}
);

roh_test(
	'REST /me for logged-in user returns stamps, level, map pins',
	function () use ( $uid ) {
		wp_set_current_user( $uid );
		$res = rest_do_request( new WP_REST_Request( 'GET', '/roh/v1/passport/me' ) );
		roh_assert_same( 200, $res->get_status() );
		$d = $res->get_data();
		roh_assert_same( 'EXPLORER', $d['level']['label'] );
		roh_assert( count( $d['map'] ) >= 4, 'map pins' );
		$collected = array_values( array_filter( $d['map'], static fn( $p ) => $p['collected'] ) );
		roh_assert_same( 2, count( $collected ), 'collected pins' );
		wp_set_current_user( 0 );
	}
);

roh_test(
	'votes: one per user per round; closed/unknown rejected',
	function () use ( $uid ) {
		$prev = get_option( 'roh_passport_proposals', null );
		update_option(
			'roh_passport_proposals',
			array(
				'round'     => 'test-round',
				'open'      => true,
				'proposals' => array(
					array( 'key' => 'alpha', 'title' => 'Alpha', 'summary' => '' ),
					array( 'key' => 'beta', 'title' => 'Beta', 'summary' => '' ),
				),
			)
		);
		roh_assert_same( true, roh_passport_cast_vote( $uid, 'alpha' ) );
		roh_assert_same( 'roh_passport_already_voted', roh_passport_cast_vote( $uid, 'beta' )->get_error_code() );
		roh_assert_same( 'roh_passport_unknown_proposal', roh_passport_cast_vote( $uid, 'zzz' )->get_error_code() );
		roh_assert_same( 1, roh_passport_vote_tally()['alpha'] );
		delete_user_meta( $uid, roh_passport_vote_meta_key( 'test-round' ) );
		null === $prev ? delete_option( 'roh_passport_proposals' ) : update_option( 'roh_passport_proposals', $prev );
	}
);

roh_test(
	'shortcode renders passport with disclaimer for logged-in and anonymous users',
	function () use ( $uid ) {
		wp_set_current_user( $uid );
		$html = do_shortcode( '[roh_passport]' );
		roh_assert( false !== strpos( $html, 'PORCELAIN KEEPER' ), 'stamp rendered' );
		roh_assert( false !== strpos( $html, 'no monetary value' ), 'disclaimer' );
		roh_assert( false !== strpos( $html, '<svg class="roh-pp-map"' ), 'map' );
		wp_set_current_user( 0 );
		$html = do_shortcode( '[roh_passport]' );
		roh_assert( false !== strpos( $html, 'data-roh-signup' ), 'signup form for anonymous' );
	}
);

roh_test(
	'privacy exporter and eraser cover stamps',
	function () use ( $uid, $wpdb, $table ) {
		$email = get_userdata( $uid )->user_email;
		$exp   = roh_passport_export_personal_data( $email );
		roh_assert( count( $exp['data'] ) >= 2, 'exported items' );
		$er = roh_passport_erase_personal_data( $email );
		roh_assert_same( true, $er['items_removed'] );
		roh_assert_same( 0, (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d", $uid ) ) );
	}
);

// Cleanup.
require_once ABSPATH . 'wp-admin/includes/user.php';
foreach ( $created['orders'] as $o ) {
	$wpdb->delete( $table, array( 'source_order_id' => $o ), array( '%d' ) );
}
foreach ( array_filter( $created['signups'] ) as $sid ) {
	wp_delete_post( $sid, true );
}
foreach ( $created['users'] as $u ) {
	wp_delete_user( $u );
}
// Range scan instead of LIKE (the SQLite translator emits a PHP deprecation on LIKE).
foreach ( array( '_transient_roh_pp_rl_', '_transient_timeout_roh_pp_rl_' ) as $prefix ) {
	foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name >= %s AND option_name < %s", $prefix, $prefix . '~' ) ) as $opt ) {
		delete_option( $opt );
	}
}

roh_test_summary();
