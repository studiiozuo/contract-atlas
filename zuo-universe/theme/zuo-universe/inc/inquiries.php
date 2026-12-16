<?php
/**
 * Inquiries: validation, anti-spam, storage, notification, retention, privacy tools.
 *
 * Used by the REST endpoint (JS-enhanced form) and admin-post.php (no-JS form).
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

const ZUO_INQ_MIN_SECONDS = 3;
const ZUO_INQ_MAX_PER_HOUR = 5;

/** Signed time token placed in the form; proves a human spent a few seconds on the page. */
function zuo_form_token(): string {
	$t = (string) time();
	return $t . '.' . substr( wp_hash( 'zuo-inquiry|' . $t, 'nonce' ), 0, 20 );
}

/** Verify the time token. */
function zuo_verify_form_token( string $token ): bool {
	$parts = explode( '.', $token );
	if ( 2 !== count( $parts ) || ! ctype_digit( $parts[0] ) ) {
		return false;
	}
	$expected = substr( wp_hash( 'zuo-inquiry|' . $parts[0], 'nonce' ), 0, 20 );
	if ( ! hash_equals( $expected, $parts[1] ) ) {
		return false;
	}
	$age = time() - (int) $parts[0];
	return $age >= ZUO_INQ_MIN_SECONDS && $age <= DAY_IN_SECONDS;
}

/** Privacy-preserving client fingerprint for rate limiting (never stored raw). */
function zuo_client_hash(): string {
	$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '0.0.0.0';
	return substr( wp_hash( 'zuo-ip|' . $ip ), 0, 24 );
}

/** Generic rate limiter. Returns false when the limit is exceeded. */
function zuo_rate_limit( string $bucket, int $max, int $window ): bool {
	$key   = 'zuo_rl_' . $bucket . '_' . zuo_client_hash();
	$count = (int) get_transient( $key );
	if ( $count >= $max ) {
		return false;
	}
	set_transient( $key, $count + 1, $window );
	return true;
}

/**
 * Validate and save an inquiry.
 *
 * @param array $raw Unslashed input.
 * @return array{ok:bool,errors:array<string,string>,message:string,id?:int}
 */
function zuo_process_inquiry( array $raw ): array {
	$errors = array();
	$fail   = static fn( array $e, string $m ) => array( 'ok' => false, 'errors' => $e, 'message' => $m );

	// Honeypot: silently accept to not teach bots, but store nothing.
	if ( ! empty( $raw['website_url'] ) ) {
		return array( 'ok' => true, 'errors' => array(), 'message' => __( 'Thank you — your message has been received.', 'zuo-universe' ) );
	}
	if ( ! zuo_verify_form_token( (string) ( $raw['zuo_t'] ?? '' ) ) ) {
		return $fail( array( 'form' => 'token' ), __( 'The form expired or was sent too quickly. Please wait a moment and try again.', 'zuo-universe' ) );
	}

	$data = array(
		'pathway' => sanitize_key( (string) ( $raw['pathway'] ?? '' ) ),
		'name'    => sanitize_text_field( (string) ( $raw['name'] ?? '' ) ),
		'email'   => sanitize_email( (string) ( $raw['email'] ?? '' ) ),
		'company' => sanitize_text_field( (string) ( $raw['company'] ?? '' ) ),
		'service' => sanitize_text_field( (string) ( $raw['service'] ?? '' ) ),
		'budget'  => sanitize_key( (string) ( $raw['budget'] ?? '' ) ),
		'message' => sanitize_textarea_field( (string) ( $raw['message'] ?? '' ) ),
		'consent' => empty( $raw['consent'] ) ? 0 : 1,
		'source'  => esc_url_raw( (string) ( $raw['source'] ?? '' ) ),
	);

	if ( ! array_key_exists( $data['pathway'], zuo_choices( 'inquiry_path' ) ) ) {
		$errors['pathway'] = __( 'Choose what you would like to discuss.', 'zuo-universe' );
	}
	if ( mb_strlen( $data['name'] ) < 2 || mb_strlen( $data['name'] ) > 120 ) {
		$errors['name'] = __( 'Please enter your name.', 'zuo-universe' );
	}
	if ( ! is_email( $data['email'] ) ) {
		$errors['email'] = __( 'Please enter a valid email address.', 'zuo-universe' );
	}
	if ( mb_strlen( $data['message'] ) < 20 ) {
		$errors['message'] = __( 'Tell me a little more — at least 20 characters.', 'zuo-universe' );
	} elseif ( mb_strlen( $data['message'] ) > 5000 ) {
		$errors['message'] = __( 'Please keep the description under 5,000 characters.', 'zuo-universe' );
	}
	if ( ! array_key_exists( $data['budget'], zuo_choices( 'budget' ) ) ) {
		$data['budget'] = '';
	}
	if ( mb_strlen( $data['company'] ) > 160 || mb_strlen( $data['service'] ) > 160 ) {
		$errors['company'] = __( 'That field is too long.', 'zuo-universe' );
	}
	if ( ! $data['consent'] ) {
		$errors['consent'] = __( 'Please confirm you agree to the privacy note so I can store your message.', 'zuo-universe' );
	}
	if ( $errors ) {
		return $fail( $errors, __( 'Please check the highlighted fields.', 'zuo-universe' ) );
	}
	if ( ! zuo_rate_limit( 'inq', ZUO_INQ_MAX_PER_HOUR, HOUR_IN_SECONDS ) ) {
		return $fail( array( 'form' => 'rate' ), __( 'Too many messages from this connection. Please try again later.', 'zuo-universe' ) );
	}

	$is_spammy = preg_match_all( '#https?://#i', $data['message'] ) > 3;
	$paths     = zuo_choices( 'inquiry_path' );
	$id        = wp_insert_post(
		array(
			'post_type'   => 'zuo_inquiry',
			'post_status' => 'private',
			'post_title'  => sprintf( '%s — %s', $paths[ $data['pathway'] ], $data['name'] ),
		),
		true
	);
	if ( is_wp_error( $id ) ) {
		return $fail( array( 'form' => 'save' ), __( 'Your message could not be saved. Please try again.', 'zuo-universe' ) );
	}
	foreach ( $data as $k => $v ) {
		update_post_meta( $id, 'zuo_inq_' . $k, $v );
	}
	update_post_meta( $id, 'zuo_inq_state', $is_spammy ? 'spam' : 'new' );

	if ( ! $is_spammy ) {
		zuo_notify_inquiry( $id, $data );
	}

	return array(
		'ok'      => true,
		'errors'  => array(),
		'message' => __( 'Thank you — your message has been received. I read every inquiry personally.', 'zuo-universe' ),
		'id'      => (int) $id,
	);
}

/** Email administrator-configured recipients only. */
function zuo_notify_inquiry( int $id, array $data ): void {
	$s = zuo_settings();
	if ( empty( $s['inquiry_notify'] ) || empty( $s['inquiry_recipients'] ) ) {
		return;
	}
	$to = array_filter( array_map( 'trim', explode( ',', $s['inquiry_recipients'] ) ), 'is_email' );
	if ( ! $to ) {
		return;
	}
	$paths   = zuo_choices( 'inquiry_path' );
	$budgets = zuo_choices( 'budget' );
	$body    = sprintf(
		"New inquiry: %s\n\nName: %s\nEmail: %s\nCompany: %s\nService: %s\nBudget: %s\n\n%s\n\nView in WordPress: %s",
		$paths[ $data['pathway'] ],
		$data['name'],
		$data['email'],
		$data['company'],
		$data['service'],
		$budgets[ $data['budget'] ] ?? '',
		$data['message'],
		admin_url( 'post.php?post=' . $id . '&action=edit' )
	);
	$headers = array( 'Reply-To: ' . sanitize_email( $data['email'] ) );
	wp_mail( $to, '[' . wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ) . '] ' . $paths[ $data['pathway'] ], $body, $headers );
}

/** No-JS submission through admin-post.php. */
function zuo_handle_inquiry_post(): void {
	// phpcs:ignore WordPress.Security.NonceVerification -- signed time token verified in zuo_process_inquiry; works with page caching.
	$raw    = wp_unslash( $_POST );
	$result = zuo_process_inquiry( is_array( $raw ) ? $raw : array() );
	$back   = wp_get_referer() ?: home_url( '/next-build/' );
	$back   = remove_query_arg( array( 'inquiry', 'inquiry_error' ), $back );
	$back   = $result['ok'] ? add_query_arg( 'inquiry', 'sent', $back ) : add_query_arg( 'inquiry_error', rawurlencode( $result['message'] ), $back );
	wp_safe_redirect( $back . '#inquiry' );
	exit;
}
add_action( 'admin_post_nopriv_zuo_inquiry', 'zuo_handle_inquiry_post' );
add_action( 'admin_post_zuo_inquiry', 'zuo_handle_inquiry_post' );

/** Admin list columns. */
add_filter(
	'manage_zuo_inquiry_posts_columns',
	static fn( $cols ) => array(
		'cb'          => $cols['cb'],
		'title'       => __( 'Inquiry', 'zuo-universe' ),
		'zuo_email'   => __( 'Email', 'zuo-universe' ),
		'zuo_budget'  => __( 'Budget', 'zuo-universe' ),
		'zuo_state'   => __( 'Status', 'zuo-universe' ),
		'date'        => $cols['date'],
	)
);
add_action(
	'manage_zuo_inquiry_posts_custom_column',
	static function ( string $col, int $id ) {
		switch ( $col ) {
			case 'zuo_email':
				echo esc_html( (string) get_post_meta( $id, 'zuo_inq_email', true ) );
				break;
			case 'zuo_budget':
				echo esc_html( zuo_choices( 'budget' )[ (string) get_post_meta( $id, 'zuo_inq_budget', true ) ] ?? '' );
				break;
			case 'zuo_state':
				echo esc_html( zuo_choices( 'inquiry_state' )[ (string) get_post_meta( $id, 'zuo_inq_state', true ) ] ?? '' );
				break;
		}
	},
	10,
	2
);

/** Retention: delete inquiries older than the configured number of days. */
add_action(
	'init',
	static function () {
		if ( ! wp_next_scheduled( 'zuo_inquiry_retention' ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', 'zuo_inquiry_retention' );
		}
	}
);
add_action(
	'zuo_inquiry_retention',
	static function () {
		$days = (int) zuo_opt( 'inquiry_retention' );
		$old  = get_posts(
			array(
				'post_type'      => 'zuo_inquiry',
				'post_status'    => 'any',
				'posts_per_page' => 200,
				'fields'         => 'ids',
				'date_query'     => array( array( 'before' => $days . ' days ago' ) ),
			)
		);
		foreach ( $old as $id ) {
			wp_delete_post( $id, true );
		}
	}
);
add_action( 'switch_theme', static fn() => wp_clear_scheduled_hook( 'zuo_inquiry_retention' ) );

/** Core privacy tools: export and erase inquiries by email address. */
function zuo_inquiries_by_email( string $email ): array {
	return get_posts(
		array(
			'post_type'      => 'zuo_inquiry',
			'post_status'    => 'any',
			'posts_per_page' => 100,
			'meta_key'       => 'zuo_inq_email', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'     => $email, // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
}
add_filter(
	'wp_privacy_personal_data_exporters',
	static function ( array $exporters ) {
		$exporters['zuo-inquiries'] = array(
			'exporter_friendly_name' => __( 'Zuo Universe inquiries', 'zuo-universe' ),
			'callback'               => static function ( string $email ) {
				$items = array();
				foreach ( zuo_inquiries_by_email( $email ) as $p ) {
					$data = array();
					foreach ( array( 'pathway', 'name', 'email', 'company', 'service', 'budget', 'message' ) as $k ) {
						$data[] = array( 'name' => ucfirst( $k ), 'value' => (string) get_post_meta( $p->ID, 'zuo_inq_' . $k, true ) );
					}
					$items[] = array( 'group_id' => 'zuo-inquiries', 'group_label' => 'Inquiries', 'item_id' => 'inquiry-' . $p->ID, 'data' => $data );
				}
				return array( 'data' => $items, 'done' => true );
			},
		);
		return $exporters;
	}
);
add_filter(
	'wp_privacy_personal_data_erasers',
	static function ( array $erasers ) {
		$erasers['zuo-inquiries'] = array(
			'eraser_friendly_name' => __( 'Zuo Universe inquiries', 'zuo-universe' ),
			'callback'             => static function ( string $email ) {
				$posts = zuo_inquiries_by_email( $email );
				foreach ( $posts as $p ) {
					wp_delete_post( $p->ID, true );
				}
				return array( 'items_removed' => count( $posts ) > 0, 'items_retained' => false, 'messages' => array(), 'done' => true );
			},
		);
		return $erasers;
	}
);
