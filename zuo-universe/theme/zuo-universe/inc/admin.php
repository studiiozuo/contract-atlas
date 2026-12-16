<?php
/**
 * Zuo Universe admin: dashboard, settings tabs and tools.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'admin_menu',
	static function () {
		add_menu_page( __( 'Zuo Universe', 'zuo-universe' ), __( 'Zuo Universe', 'zuo-universe' ), 'edit_posts', 'zuo-universe', 'zuo_admin_dashboard', 'dashicons-admin-site-alt3', 3 );
		add_submenu_page( 'zuo-universe', __( 'Overview', 'zuo-universe' ), __( 'Overview', 'zuo-universe' ), 'edit_posts', 'zuo-universe', 'zuo_admin_dashboard', 0 );
		add_submenu_page( 'zuo-universe', __( 'Settings', 'zuo-universe' ), __( 'Settings', 'zuo-universe' ), 'manage_options', 'zuo-settings', 'zuo_admin_settings', 1 );
	}
);

/** Tabs of the settings screen. */
function zuo_admin_tabs(): array {
	return array(
		'general'    => __( 'Identity & sections', 'zuo-universe' ),
		'experience' => __( 'Intro & 3D environment', 'zuo-universe' ),
		'metrics'    => __( 'Production metrics & scores', 'zuo-universe' ),
		'inquiries'  => __( 'Inquiries, privacy & services', 'zuo-universe' ),
	);
}

/** Dashboard: quick actions, inquiry count, items awaiting material. */
function zuo_admin_dashboard(): void {
	if ( isset( $_POST['zuo_seed'] ) && check_admin_referer( 'zuo_seed' ) && current_user_can( 'manage_options' ) ) {
		$r = zuo_import_seed();
		/* translators: 1: created count, 2: skipped count */
		echo '<div class="notice notice-success"><p>' . esc_html( sprintf( __( 'Starter content: %1$d created, %2$d already present (left untouched).', 'zuo-universe' ), $r['created'], $r['skipped'] ) ) . '</p></div>';
	}
	$new_inquiries = get_posts(
		array(
			'post_type'      => 'zuo_inquiry',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'meta_key'       => 'zuo_inq_state', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'     => 'new', // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
	$actions = array(
		array( 'post-new.php?post_type=zuo_episode', __( 'Upload a new episode', 'zuo-universe' ) ),
		array( 'post-new.php?post_type=zuo_project', __( 'Add a project', 'zuo-universe' ) ),
		array( 'post-new.php?post_type=zuo_case_study', __( 'Publish a case study', 'zuo-universe' ) ),
		array( 'edit.php?post_type=zuo_skill', __( 'Update skills', 'zuo-universe' ) ),
		array( 'upload.php', __( 'Manage videos & images', 'zuo-universe' ) ),
		array( 'admin.php?page=zuo-settings&tab=metrics', __( 'Change production metrics', 'zuo-universe' ) ),
		array( 'admin.php?page=zuo-settings&tab=experience', __( 'Configure 3D environments', 'zuo-universe' ) ),
		array( 'admin.php?page=zuo-settings&tab=general', __( 'Enable / disable sections', 'zuo-universe' ) ),
	);
	echo '<div class="wrap zuo-admin"><h1>' . esc_html__( 'Zuo Universe', 'zuo-universe' ) . '</h1>';
	echo '<p class="description">' . esc_html__( 'Everything on the site is edited here — no code changes needed.', 'zuo-universe' ) . '</p>';
	echo '<h2>' . esc_html__( 'Quick actions', 'zuo-universe' ) . '</h2><p>';
	foreach ( $actions as $a ) {
		printf( '<a class="button button-secondary" style="margin:0 6px 6px 0" href="%1$s">%2$s</a>', esc_url( admin_url( $a[0] ) ), esc_html( $a[1] ) );
	}
	echo '</p>';
	printf(
		'<h2>%1$s</h2><p><a href="%2$s">%3$s</a></p>',
		esc_html__( 'Inquiries', 'zuo-universe' ),
		esc_url( admin_url( 'edit.php?post_type=zuo_inquiry' ) ),
		/* translators: %d: count */
		esc_html( sprintf( _n( '%d new inquiry', '%d new inquiries', count( $new_inquiries ), 'zuo-universe' ), count( $new_inquiries ) ) )
	);

	echo '<h2>' . esc_html__( 'Awaiting founder material', 'zuo-universe' ) . '</h2><ul style="list-style:disc;padding-left:20px">';
	$pending = get_posts(
		array(
			'post_type'      => array_keys( zuo_post_types() ),
			'post_status'    => 'any',
			'posts_per_page' => 100,
			'meta_key'       => 'zuo_needs_material', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'     => 1, // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
	foreach ( $pending as $p ) {
		printf( '<li><a href="%1$s">%2$s</a> <span class="description">(%3$s)</span></li>', esc_url( (string) get_edit_post_link( $p->ID ) ), esc_html( get_the_title( $p ) ), esc_html( get_post_type_object( $p->post_type )->labels->singular_name ) );
	}
	if ( ! $pending ) {
		echo '<li>' . esc_html__( 'Nothing outstanding.', 'zuo-universe' ) . '</li>';
	}
	echo '</ul>';

	if ( current_user_can( 'manage_options' ) ) {
		echo '<h2>' . esc_html__( 'Tools', 'zuo-universe' ) . '</h2><form method="post">';
		wp_nonce_field( 'zuo_seed' );
		echo '<p>' . esc_html__( 'Import starter content. Existing items are never overwritten.', 'zuo-universe' ) . '</p>';
		submit_button( __( 'Import starter content', 'zuo-universe' ), 'secondary', 'zuo_seed', false );
		echo '</form>';
	}
	echo '</div>';
}

/** Small field renderer for the settings screen. */
function zuo_admin_field( string $key, string $label, string $type = 'text', array $extra = array() ): void {
	$v    = zuo_opt( $key );
	$name = ZUO_OPTION . '[' . $key . ']';
	echo '<tr><th scope="row"><label for="zuo-' . esc_attr( $key ) . '">' . esc_html( $label ) . '</label></th><td>';
	switch ( $type ) {
		case 'textarea':
			printf( '<textarea class="large-text" rows="4" id="zuo-%1$s" name="%2$s">%3$s</textarea>', esc_attr( $key ), esc_attr( $name ), esc_textarea( (string) $v ) );
			break;
		case 'checkbox':
			printf( '<label><input type="checkbox" id="zuo-%1$s" name="%2$s" value="1" %3$s> %4$s</label>', esc_attr( $key ), esc_attr( $name ), checked( (int) $v, 1, false ), esc_html( $extra['text'] ?? '' ) );
			break;
		case 'number':
			printf( '<input type="number" step="any" class="small-text" id="zuo-%1$s" name="%2$s" value="%3$s">', esc_attr( $key ), esc_attr( $name ), esc_attr( (string) $v ) );
			break;
		case 'select':
			printf( '<select id="zuo-%1$s" name="%2$s">', esc_attr( $key ), esc_attr( $name ) );
			foreach ( $extra['choices'] as $k => $l ) {
				printf( '<option value="%1$s" %2$s>%3$s</option>', esc_attr( $k ), selected( $v, $k, false ), esc_html( $l ) );
			}
			echo '</select>';
			break;
		case 'color':
			printf( '<input type="color" id="zuo-%1$s" name="%2$s" value="%3$s">', esc_attr( $key ), esc_attr( $name ), esc_attr( (string) $v ) );
			break;
		default:
			printf( '<input type="%4$s" class="regular-text" id="zuo-%1$s" name="%2$s" value="%3$s">', esc_attr( $key ), esc_attr( $name ), esc_attr( (string) $v ), esc_attr( $type ) );
	}
	if ( ! empty( $extra['help'] ) ) {
		echo '<p class="description">' . esc_html( $extra['help'] ) . '</p>';
	}
	echo '</td></tr>';
}

/** Settings screen. */
function zuo_admin_settings(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$tabs = zuo_admin_tabs();
	$tab  = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : 'general'; // phpcs:ignore WordPress.Security.NonceVerification
	if ( ! isset( $tabs[ $tab ] ) ) {
		$tab = 'general';
	}
	echo '<div class="wrap"><h1>' . esc_html__( 'Zuo Universe settings', 'zuo-universe' ) . '</h1><nav class="nav-tab-wrapper">';
	foreach ( $tabs as $k => $label ) {
		printf( '<a class="nav-tab %1$s" href="%2$s">%3$s</a>', $k === $tab ? 'nav-tab-active' : '', esc_url( admin_url( 'admin.php?page=zuo-settings&tab=' . $k ) ), esc_html( $label ) );
	}
	echo '</nav>';
	settings_errors();
	echo '<form method="post" action="options.php">';
	settings_fields( 'zuo_settings_group' );
	printf( '<input type="hidden" name="%s[_tab]" value="%s">', esc_attr( ZUO_OPTION ), esc_attr( $tab ) );
	echo '<table class="form-table" role="presentation">';
	switch ( $tab ) {
		case 'general':
			zuo_admin_field( 'name', __( 'Name', 'zuo-universe' ) );
			zuo_admin_field( 'title', __( 'Primary title', 'zuo-universe' ) );
			zuo_admin_field( 'secondary_titles', __( 'Secondary titles (one per line)', 'zuo-universe' ), 'textarea' );
			zuo_admin_field( 'tagline', __( 'Positioning line', 'zuo-universe' ) );
			zuo_admin_field( 'statement', __( 'Supporting statement', 'zuo-universe' ), 'textarea' );
			zuo_admin_field( 'disciplines', __( 'Discipline line', 'zuo-universe' ) );
			zuo_admin_field( 'education', __( 'Education (confirmed)', 'zuo-universe' ) );
			zuo_admin_field( 'contact_email', __( 'Public contact email (optional)', 'zuo-universe' ), 'email', array( 'help' => __( 'Leave blank to show only the inquiry form.', 'zuo-universe' ) ) );
			zuo_admin_field( 'social_links', __( 'Profile links (one URL per line)', 'zuo-universe' ), 'textarea', array( 'help' => __( 'Used for the contact section and as schema.org sameAs links.', 'zuo-universe' ) ) );
			echo '<tr><th scope="row">' . esc_html__( 'Sections', 'zuo-universe' ) . '</th><td><fieldset>';
			$sections = zuo_opt( 'sections' );
			foreach ( zuo_toggleable_sections() as $k => $label ) {
				printf( '<label style="display:block;margin:4px 0"><input type="checkbox" name="%1$s[sections][%2$s]" value="1" %3$s> %4$s</label>', esc_attr( ZUO_OPTION ), esc_attr( $k ), checked( ! empty( $sections[ $k ] ), true, false ), esc_html( $label ) );
			}
			echo '<p class="description">' . esc_html__( 'Disabled sections disappear from navigation, the Nexus and the sitemap, and their URLs return 404.', 'zuo-universe' ) . '</p></fieldset></td></tr>';
			break;
		case 'experience':
			zuo_admin_field( 'intro_enabled', __( 'Opening cinematic', 'zuo-universe' ), 'checkbox', array( 'text' => __( 'Play the skippable opening sequence on the home page', 'zuo-universe' ) ) );
			zuo_admin_field( 'intro_seconds', __( 'Intro length (3–5 s)', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'intro_once', __( 'Show once', 'zuo-universe' ), 'checkbox', array( 'text' => __( 'Only on a visitor\'s first visit per session', 'zuo-universe' ) ) );
			zuo_admin_field( 'scene_enabled', __( '3D scenes', 'zuo-universe' ), 'checkbox', array( 'text' => __( 'Enable WebGL environments (content is always available without them)', 'zuo-universe' ) ) );
			zuo_admin_field(
				'scene_quality',
				__( 'Rendering quality', 'zuo-universe' ),
				'select',
				array(
					'choices' => array(
						'auto'   => __( 'Automatic (recommended)', 'zuo-universe' ),
						'high'   => __( 'High', 'zuo-universe' ),
						'medium' => __( 'Medium', 'zuo-universe' ),
						'low'    => __( 'Low', 'zuo-universe' ),
						'static' => __( 'Static (no WebGL)', 'zuo-universe' ),
					),
				)
			);
			zuo_admin_field( 'particle_count', __( 'Intro particle count (high tier)', 'zuo-universe' ), 'number', array( 'help' => __( 'Scaled down automatically on lower-powered devices.', 'zuo-universe' ) ) );
			zuo_admin_field( 'accent_color', __( 'Accent light colour', 'zuo-universe' ), 'color' );
			break;
		case 'metrics':
			echo '<tr><td colspan="2"><h2>' . esc_html__( 'Production economics calculator defaults', 'zuo-universe' ) . '</h2></td></tr>';
			zuo_admin_field( 'econ_duration', __( 'Episode duration (seconds)', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'econ_hours', __( 'Production hours per episode', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'econ_cost', __( 'Direct cost per episode ($)', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'econ_revenue', __( 'Revenue per commissioned episode ($)', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'econ_episodes', __( 'Episodes per season', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'econ_note', __( 'Disclosure shown with the calculator', 'zuo-universe' ), 'textarea' );
			echo '<tr><td colspan="2"><h2>' . esc_html__( 'Capability matrix', 'zuo-universe' ) . '</h2></td></tr>';
			zuo_admin_field( 'show_scores', __( 'Numerical scores', 'zuo-universe' ), 'checkbox', array( 'text' => __( 'Show scores (untick to show evidence-based capabilities only)', 'zuo-universe' ) ) );
			zuo_admin_field( 'overall_score', __( 'Overall AI animation assessment', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'scores_note', __( 'Score disclosure', 'zuo-universe' ), 'textarea' );
			break;
		case 'inquiries':
			zuo_admin_field( 'inquiry_recipients', __( 'Notification recipients', 'zuo-universe' ), 'text', array( 'help' => __( 'Comma-separated. Only these addresses are notified. Leave blank to only store inquiries in WordPress.', 'zuo-universe' ) ) );
			zuo_admin_field( 'inquiry_notify', __( 'Email notifications', 'zuo-universe' ), 'checkbox', array( 'text' => __( 'Send an email for each new inquiry', 'zuo-universe' ) ) );
			zuo_admin_field( 'inquiry_retention', __( 'Delete inquiries after (days)', 'zuo-universe' ), 'number' );
			zuo_admin_field( 'privacy_note', __( 'Privacy note on the form', 'zuo-universe' ), 'textarea' );
			zuo_admin_field( 'python_api_url', __( 'Python service URL (optional)', 'zuo-universe' ), 'url', array( 'help' => __( 'Base URL of the optional FastAPI service. Leave blank for the WordPress-only fallback.', 'zuo-universe' ) ) );
			zuo_admin_field( 'analytics_enabled', __( 'Portfolio analytics', 'zuo-universe' ), 'checkbox', array( 'text' => __( 'Send anonymous environment-view counts to the Python service', 'zuo-universe' ) ) );
			break;
	}
	echo '</table>';
	submit_button();
	echo '</form></div>';
}

/** Links on the inquiries list. */
add_filter(
	'post_row_actions',
	static function ( array $actions, WP_Post $post ) {
		if ( 'zuo_inquiry' === $post->post_type ) {
			unset( $actions['inline hide-if-no-js'], $actions['view'] );
		}
		return $actions;
	},
	10,
	2
);
