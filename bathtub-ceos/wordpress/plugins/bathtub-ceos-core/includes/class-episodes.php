<?php
/**
 * Bathtub CEOs · Season 1 episodes, unlocked by a Season pass.
 *
 * - The founder adds the 11 episodes in wp-admin (BATHTUB CEOs → Episodes):
 *   title, summary, length, poster and the video file. Video files are kept
 *   in a private folder (see dir()), never in the public media library.
 * - The Season pass is a WooCommerce product created here as a DRAFT with no
 *   price. It goes on sale only after the founder sets a price, approves and
 *   publishes it, and switches on ordering and payments.
 * - A viewer can watch an episode if it is marked free, if they are an
 *   administrator, or if their account bought the Season pass. Videos are
 *   served through a short-lived signed link that is checked on every request.
 * - Every change is written to the audit log.
 *
 * @package BathtubCEOsCore
 */

defined( 'ABSPATH' ) || exit;

final class BC_Episodes {

	const OPTION   = 'bc_episodes';
	const SEASON   = 1;
	const COUNT    = 11;
	const CAP      = 'manage_options';
	const LINK_TTL = 900; // Signed stream links last 15 minutes.
	const TYPES    = array( 'mp4' => 'video/mp4', 'webm' => 'video/webm', 'mov' => 'video/quicktime', 'm4v' => 'video/mp4' );

	public static function init(): void {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ), 21 );
		add_action( 'admin_post_bc_episodes_save', array( __CLASS__, 'save' ) );
		add_action( 'admin_post_bc_episodes_create_pass', array( __CLASS__, 'create_pass' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
		add_action( 'init', array( __CLASS__, 'stream' ), 1 );
	}

	/* ------------------------------------------------------------ data ---- */

	/** Private folder for the video files. Override with BC_EPISODES_DIR (ideally outside the web root). */
	public static function dir(): string {
		$dir = defined( 'BC_EPISODES_DIR' ) ? (string) BC_EPISODES_DIR : wp_upload_dir()['basedir'] . '/bc-episodes-private';
		if ( ! is_dir( $dir ) ) {
			wp_mkdir_p( $dir );
		}
		// Belt and braces for Apache; nginx needs a deny rule (see README).
		if ( is_dir( $dir ) && ! file_exists( $dir . '/.htaccess' ) ) {
			file_put_contents( $dir . '/.htaccess', "Require all denied\nDeny from all\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
			file_put_contents( $dir . '/index.php', "<?php\n// Silence.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		}
		return untrailingslashit( $dir );
	}

	/** @return array{pass_product:int, episodes:array<int, array<string, mixed>>} */
	public static function data(): array {
		$d    = get_option( self::OPTION );
		$d    = is_array( $d ) ? $d : array();
		$eps  = array();
		for ( $n = 1; $n <= self::COUNT; $n++ ) {
			$e          = $d['episodes'][ $n ] ?? array();
			$eps[ $n ]  = array(
				'title'   => (string) ( $e['title'] ?? '' ),
				'summary' => (string) ( $e['summary'] ?? '' ),
				'minutes' => (int) ( $e['minutes'] ?? 0 ),
				'poster'  => (int) ( $e['poster'] ?? 0 ),
				'file'    => (string) ( $e['file'] ?? '' ),
				'free'    => ! empty( $e['free'] ),
			);
		}
		return array( 'pass_product' => (int) ( $d['pass_product'] ?? 0 ), 'episodes' => $eps );
	}

	private static function file_path( string $file ): string {
		$file = sanitize_file_name( $file );
		$path = self::dir() . '/' . $file;
		return ( $file && isset( self::TYPES[ strtolower( pathinfo( $file, PATHINFO_EXTENSION ) ) ] ) && is_file( $path ) ) ? $path : '';
	}

	private static function pass_product() {
		$id = self::data()['pass_product'];
		return $id && function_exists( 'wc_get_product' ) ? wc_get_product( $id ) : null;
	}

	/** The pass can be bought: published, priced, ordering and payments switched on. */
	public static function pass_on_sale(): bool {
		$p = self::pass_product();
		return $p && 'publish' === $p->get_status() && '' !== $p->get_price() && BC_Settings::get( 'ordering_enabled' ) && BC_Settings::get( 'payments_enabled' );
	}

	public static function owns_pass( int $user_id ): bool {
		$p = self::pass_product();
		return $user_id && $p && function_exists( 'wc_customer_bought_product' ) && wc_customer_bought_product( '', $user_id, $p->get_id() );
	}

	public static function can_watch( int $n, int $user_id ): bool {
		$e = self::data()['episodes'][ $n ] ?? null;
		if ( ! $e ) {
			return false;
		}
		return $e['free'] || BC_Episode_Goals::unlocked( $n ) || ( $user_id && user_can( $user_id, self::CAP ) ) || self::owns_pass( $user_id );
	}

	private static function sign( int $n, int $user_id, int $exp ): string {
		return hash_hmac( 'sha256', "bc-episode|{$n}|{$user_id}|{$exp}", wp_salt( 'auth' ) );
	}

	/* ------------------------------------------------------------ REST ---- */

	public static function routes(): void {
		register_rest_route(
			'bc/v1',
			'/episodes',
			array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'rest_list' ), 'permission_callback' => '__return_true' )
		);
		register_rest_route(
			'bc/v1',
			'/episodes/(?P<n>\d+)/play',
			array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'rest_play' ), 'permission_callback' => '__return_true' )
		);
	}

	/** Public list. Never includes a video address. */
	public static function rest_list(): WP_REST_Response {
		$uid  = get_current_user_id();
		$d    = self::data();
		$p    = self::pass_product();
		$sale = self::pass_on_sale();
		$out  = array();
		foreach ( $d['episodes'] as $n => $e ) {
			$out[] = array(
				'n'       => $n,
				'title'   => $e['title'],
				'summary' => $e['summary'],
				'minutes' => $e['minutes'],
				'poster'  => $e['poster'] ? (string) wp_get_attachment_image_url( $e['poster'], 'large' ) : '',
				'ready'   => (bool) self::file_path( $e['file'] ),
				'free'    => $e['free'],
				'locked'  => ! self::can_watch( $n, $uid ),
				'goal'    => BC_Episode_Goals::public_goal( $n ),
			);
		}
		return new WP_REST_Response(
			array(
				'season'   => self::SEASON,
				'total'    => self::COUNT,
				'owned'    => self::owns_pass( $uid ),
				'loggedIn' => (bool) $uid,
				'login'    => wp_login_url( bc_core_episodes_page_url() ),
				'pass'     => array(
					'on_sale' => $sale,
					'price'   => $sale ? wp_strip_all_tags( wc_price( $p->get_price() ) ) : '',
					'url'     => $sale ? add_query_arg( 'add-to-cart', $p->get_id(), wc_get_checkout_url() ) : '',
				),
				'episodes' => $out,
				'counted'  => BC_Episode_Goals::tally()['counted_at'],
			)
		);
	}

	/** A short-lived signed link for one episode, only for viewers allowed to watch it. */
	public static function rest_play( WP_REST_Request $r ) {
		$n   = (int) $r['n'];
		$uid = get_current_user_id();
		$e   = self::data()['episodes'][ $n ] ?? null;
		if ( ! $e || ! self::file_path( $e['file'] ) ) {
			return new WP_Error( 'bc_episode_missing', __( 'This episode is not available yet.', 'bathtub-ceos-core' ), array( 'status' => 404 ) );
		}
		if ( ! self::can_watch( $n, $uid ) ) {
			return new WP_Error( 'bc_episode_locked', __( 'Unlock Season 1 to watch this episode.', 'bathtub-ceos-core' ), array( 'status' => 403 ) );
		}
		$exp = time() + self::LINK_TTL;
		$url = add_query_arg( array( 'bc_episode' => $n, 'u' => $uid, 'exp' => $exp, 'sig' => self::sign( $n, $uid, $exp ) ), home_url( '/' ) );
		return new WP_REST_Response( array( 'src' => $url, 'expires' => $exp ) );
	}

	/* ---------------------------------------------------------- stream ---- */

	/** Serves a video for a valid signed link, with byte ranges so phones can seek. */
	public static function stream(): void {
		if ( ! isset( $_GET['bc_episode'], $_GET['u'], $_GET['exp'], $_GET['sig'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification -- signed link instead of a nonce.
			return;
		}
		$n   = absint( $_GET['bc_episode'] ); // phpcs:ignore WordPress.Security.NonceVerification
		$uid = absint( $_GET['u'] ); // phpcs:ignore WordPress.Security.NonceVerification
		$exp = absint( $_GET['exp'] ); // phpcs:ignore WordPress.Security.NonceVerification
		$sig = sanitize_text_field( wp_unslash( $_GET['sig'] ) ); // phpcs:ignore WordPress.Security.NonceVerification
		$e   = self::data()['episodes'][ $n ] ?? null;
		$ok  = $e && $exp >= time() && hash_equals( self::sign( $n, $uid, $exp ), $sig ) && self::can_watch( $n, $uid );
		$path = $ok ? self::file_path( $e['file'] ) : '';
		if ( ! $path ) {
			status_header( 403 );
			nocache_headers();
			exit;
		}
		$size  = filesize( $path );
		$start = 0;
		$end   = $size - 1;
		if ( isset( $_SERVER['HTTP_RANGE'] ) && preg_match( '/bytes=(\d*)-(\d*)/', sanitize_text_field( wp_unslash( $_SERVER['HTTP_RANGE'] ) ), $m ) ) {
			$start = '' === $m[1] ? max( 0, $size - (int) $m[2] ) : (int) $m[1];
			$end   = ( '' === $m[1] || '' === $m[2] ) ? $end : min( (int) $m[2], $end );
			if ( $start > $end || $start >= $size ) {
				status_header( 416 );
				header( "Content-Range: bytes */{$size}" );
				exit;
			}
			status_header( 206 );
			header( "Content-Range: bytes {$start}-{$end}/{$size}" );
		} else {
			status_header( 200 );
		}
		header( 'Content-Type: ' . self::TYPES[ strtolower( pathinfo( $path, PATHINFO_EXTENSION ) ) ] );
		header( 'Accept-Ranges: bytes' );
		header( 'Content-Length: ' . ( $end - $start + 1 ) );
		header( 'Cache-Control: private, max-age=' . self::LINK_TTL );
		header( 'X-Robots-Tag: noindex' );
		header( 'Content-Disposition: inline' );
		$fh = fopen( $path, 'rb' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		fseek( $fh, $start );
		$left = $end - $start + 1;
		while ( $left > 0 && ! feof( $fh ) ) {
			$chunk = fread( $fh, min( 1048576, $left ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions
			$left -= strlen( $chunk );
			echo $chunk; // phpcs:ignore WordPress.Security.EscapeOutput -- binary video data.
			flush();
		}
		fclose( $fh ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		exit;
	}

	/* ----------------------------------------------------------- admin ---- */

	public static function menu(): void {
		add_submenu_page( BC_Admin::SLUG, __( 'Season 1 episodes', 'bathtub-ceos-core' ), __( 'Episodes', 'bathtub-ceos-core' ), self::CAP, BC_Admin::SLUG . '-episodes', array( __CLASS__, 'render' ) );
	}

	private static function files(): array {
		$out = array();
		foreach ( (array) glob( self::dir() . '/*' ) as $f ) {
			if ( isset( self::TYPES[ strtolower( pathinfo( $f, PATHINFO_EXTENSION ) ) ] ) ) {
				$out[] = basename( $f );
			}
		}
		return $out;
	}

	public static function render(): void {
		if ( ! current_user_can( self::CAP ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		$d     = self::data();
		$files = self::files();
		$p     = self::pass_product();
		echo '<div class="wrap"><h1>' . esc_html__( 'Season 1 episodes', 'bathtub-ceos-core' ) . '</h1>';
		if ( isset( $_GET['saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			echo '<div class="notice notice-success inline"><p>' . esc_html__( 'Saved. The change is in the audit log.', 'bathtub-ceos-core' ) . '</p></div>';
		}

		echo '<h2>' . esc_html__( 'Season pass', 'bathtub-ceos-core' ) . '</h2>';
		if ( ! $p ) {
			echo '<p>' . esc_html__( 'No Season pass product yet. Creating one makes a draft WooCommerce product with no price. Nothing goes on sale.', 'bathtub-ceos-core' ) . '</p>';
			printf( '<form method="post" action="%s">', esc_url( admin_url( 'admin-post.php' ) ) );
			wp_nonce_field( 'bc_episodes_create_pass' );
			echo '<input type="hidden" name="action" value="bc_episodes_create_pass">';
			submit_button( __( 'Create the Season 1 pass as a draft', 'bathtub-ceos-core' ), 'secondary', 'submit', false );
			echo '</form>';
		} else {
			$steps = array(
				__( 'Price set', 'bathtub-ceos-core' )         => '' !== $p->get_price(),
				__( 'Published', 'bathtub-ceos-core' )         => 'publish' === $p->get_status(),
				__( 'Ordering switched on', 'bathtub-ceos-core' ) => BC_Settings::get( 'ordering_enabled' ),
				__( 'Payments switched on', 'bathtub-ceos-core' ) => BC_Settings::get( 'payments_enabled' ),
			);
			printf( '<p><a href="%s">%s</a> · %s</p><ul>', esc_url( (string) get_edit_post_link( $p->get_id() ) ), esc_html( $p->get_name() ), self::pass_on_sale() ? '<strong>' . esc_html__( 'On sale', 'bathtub-ceos-core' ) . '</strong>' : esc_html__( 'Not on sale', 'bathtub-ceos-core' ) );
			foreach ( $steps as $label => $done ) {
				printf( '<li>%s %s</li>', $done ? '✅' : '⬜', esc_html( $label ) );
			}
			echo '</ul>';
		}

		echo '<h2>' . esc_html__( 'Episodes', 'bathtub-ceos-core' ) . '</h2>';
		printf( '<p>%s <code>%s</code>. %s</p>', esc_html__( 'Video files live in a private folder:', 'bathtub-ceos-core' ), esc_html( self::dir() ), esc_html__( 'Upload here, or copy files there over SFTP and pick them below. Files are only ever served through signed links to viewers allowed to watch.', 'bathtub-ceos-core' ) );
		printf( '<form method="post" enctype="multipart/form-data" action="%s">', esc_url( admin_url( 'admin-post.php' ) ) );
		wp_nonce_field( 'bc_episodes_save' );
		echo '<input type="hidden" name="action" value="bc_episodes_save"><table class="widefat striped"><thead><tr><th>#</th><th>Title</th><th>Summary</th><th>Minutes</th><th>Poster (media ID)</th><th>Video file</th><th>Free</th></tr></thead><tbody>';
		foreach ( $d['episodes'] as $n => $e ) {
			$opts = '<option value="">' . esc_html__( '— none —', 'bathtub-ceos-core' ) . '</option>';
			foreach ( $files as $f ) {
				$opts .= sprintf( '<option value="%1$s"%2$s>%1$s</option>', esc_attr( $f ), selected( $f, $e['file'], false ) );
			}
			printf(
				'<tr><td>%1$d</td><td><input name="ep[%1$d][title]" value="%2$s" class="regular-text"></td><td><textarea name="ep[%1$d][summary]" rows="2" cols="34">%3$s</textarea></td><td><input type="number" min="0" max="600" name="ep[%1$d][minutes]" value="%4$d" style="width:5em"></td><td><input type="number" min="0" name="ep[%1$d][poster]" value="%5$d" style="width:7em"></td><td><select name="ep[%1$d][file]">%6$s</select><br><input type="file" name="ep_file_%1$d" accept="video/mp4,video/webm,video/quicktime"></td><td><input type="checkbox" name="ep[%1$d][free]" value="1"%7$s></td></tr>',
				(int) $n,
				esc_attr( $e['title'] ),
				esc_textarea( $e['summary'] ),
				(int) $e['minutes'],
				(int) $e['poster'],
				$opts, // phpcs:ignore WordPress.Security.EscapeOutput -- built from escaped parts.
				checked( $e['free'], true, false )
			);
		}
		echo '</tbody></table>';
		submit_button( __( 'Save episodes', 'bathtub-ceos-core' ) );
		echo '</form>';
		BC_Episode_Goals::render_admin();
		echo '</div>';
	}

	public static function save(): void {
		if ( ! current_user_can( self::CAP ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		check_admin_referer( 'bc_episodes_save' );
		$d   = self::data();
		$in  = isset( $_POST['ep'] ) && is_array( $_POST['ep'] ) ? wp_unslash( $_POST['ep'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- sanitized per field below.
		$dir = self::dir();
		for ( $n = 1; $n <= self::COUNT; $n++ ) {
			$row  = (array) ( $in[ $n ] ?? array() );
			$file = sanitize_file_name( (string) ( $row['file'] ?? '' ) );
			$key  = 'ep_file_' . $n;
			if ( ! empty( $_FILES[ $key ]['tmp_name'] ) && is_uploaded_file( $_FILES[ $key ]['tmp_name'] ) ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
				$name = sanitize_file_name( (string) $_FILES[ $key ]['name'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
				$ext  = strtolower( pathinfo( $name, PATHINFO_EXTENSION ) );
				$type = wp_check_filetype_and_ext( $_FILES[ $key ]['tmp_name'], $name, self::TYPES ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
				if ( isset( self::TYPES[ $ext ] ) && $type['ext'] ) {
					// An unguessable name: the folder may be reachable on hosts that ignore .htaccess (nginx).
					$target = sprintf( 's%d-e%02d-%s.%s', self::SEASON, $n, bin2hex( random_bytes( 16 ) ), $ext );
					if ( move_uploaded_file( $_FILES[ $key ]['tmp_name'], $dir . '/' . $target ) ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
						$file = $target;
						BC_Audit_Log::record( 'episodes.file_uploaded', 'episode', $n, array( 'file' => $target ) );
					}
				}
			}
			$d['episodes'][ $n ] = array(
				'title'   => sanitize_text_field( (string) ( $row['title'] ?? '' ) ),
				'summary' => sanitize_textarea_field( (string) ( $row['summary'] ?? '' ) ),
				'minutes' => min( 600, absint( $row['minutes'] ?? 0 ) ),
				'poster'  => absint( $row['poster'] ?? 0 ),
				'file'    => self::file_path( $file ) ? $file : '',
				'free'    => ! empty( $row['free'] ),
			);
		}
		update_option( self::OPTION, $d, false );
		BC_Audit_Log::record(
			'episodes.saved',
			'season',
			self::SEASON,
			array(
				'ready' => count( array_filter( wp_list_pluck( $d['episodes'], 'file' ) ) ),
				'free'  => array_keys( array_filter( wp_list_pluck( $d['episodes'], 'free' ) ) ),
			)
		);
		wp_safe_redirect( admin_url( 'admin.php?page=' . BC_Admin::SLUG . '-episodes&saved=1' ) );
		exit;
	}

	/** Creates the Season pass as a draft, virtual product with no price. */
	public static function create_pass(): void {
		if ( ! current_user_can( self::CAP ) ) {
			wp_die( esc_html__( 'Not allowed.', 'bathtub-ceos-core' ), 403 );
		}
		check_admin_referer( 'bc_episodes_create_pass' );
		if ( ! class_exists( 'WC_Product_Simple' ) ) {
			wp_die( esc_html__( 'WooCommerce is needed to sell the Season pass.', 'bathtub-ceos-core' ) );
		}
		$d = self::data();
		if ( ! self::pass_product() ) {
			$p = new WC_Product_Simple();
			$p->set_name( 'BATHTUB CEOs · Season 1 pass' );
			$p->set_status( 'draft' );
			$p->set_virtual( true );
			$p->set_sold_individually( true );
			$p->set_catalog_visibility( 'hidden' );
			$p->set_short_description( 'Unlocks all 11 episodes of BATHTUB CEOs Season 1 on this site.' );
			$p->update_meta_data( '_bc_season_pass', self::SEASON );
			$p->update_meta_data( '_bc_approval_status', 'draft' );
			$d['pass_product'] = $p->save();
			update_option( self::OPTION, $d, false );
			BC_Audit_Log::record( 'episodes.pass_created', 'product', $d['pass_product'], array( 'status' => 'draft', 'price' => null ) );
		}
		wp_safe_redirect( admin_url( 'admin.php?page=' . BC_Admin::SLUG . '-episodes&saved=1' ) );
		exit;
	}
}
