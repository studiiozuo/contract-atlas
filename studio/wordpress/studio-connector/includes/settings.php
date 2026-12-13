<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action( 'admin_menu', function () {
	add_options_page( 'Studio Connector', 'Studio Connector', 'manage_options', 'studio-connector', 'studio_connector_settings_page' );
} );

add_action( 'admin_init', function () {
	register_setting( 'studio_connector', 'studio_api_base', array(
		'type'              => 'string',
		'sanitize_callback' => function ( $v ) {
			$v = esc_url_raw( trim( (string) $v ) );
			return ( 0 === strpos( $v, 'https://' ) || 0 === strpos( $v, 'http://localhost' ) ) ? untrailingslashit( $v ) : '';
		},
	) );
	register_setting( 'studio_connector', 'studio_plugin_key', array( 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field' ) );
	register_setting( 'studio_connector', 'studio_privacy_url', array( 'type' => 'string', 'sanitize_callback' => 'esc_url_raw' ) );
} );

function studio_connector_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	delete_transient( 'studio_catalog' );
	$catalog = Studio_API::catalog();
	?>
	<div class="wrap">
		<h1>Studio Connector</h1>
		<form method="post" action="options.php">
			<?php settings_fields( 'studio_connector' ); ?>
			<table class="form-table" role="presentation">
				<tr><th scope="row"><label for="studio_api_base">Command Center URL</label></th>
					<td><input name="studio_api_base" id="studio_api_base" type="url" class="regular-text" value="<?php echo esc_attr( get_option( 'studio_api_base' ) ); ?>" placeholder="https://studio-api.example.com">
					<p class="description">Must be https://.</p></td></tr>
				<tr><th scope="row"><label for="studio_plugin_key">Plugin key</label></th>
					<td><input name="studio_plugin_key" id="studio_plugin_key" type="password" class="regular-text" value="<?php echo esc_attr( get_option( 'studio_plugin_key' ) ); ?>" autocomplete="off">
					<p class="description">Same value as <code>WP_PLUGIN_SECRET</code> on the server. Prefer <code>define( 'STUDIO_PLUGIN_KEY', '…' );</code> in wp-config.php.</p></td></tr>
				<tr><th scope="row"><label for="studio_privacy_url">Privacy policy URL</label></th>
					<td><input name="studio_privacy_url" id="studio_privacy_url" type="url" class="regular-text" value="<?php echo esc_attr( get_option( 'studio_privacy_url' ) ); ?>"></td></tr>
			</table>
			<?php submit_button(); ?>
		</form>
		<h2>Connection</h2>
		<p><?php echo $catalog ? '✅ Connected — ' . count( $catalog['packages'] ) . ' packages loaded.' : '⚠️ Not connected yet.'; ?></p>
		<h2>Shortcodes</h2>
		<ul>
			<li><code>[studio_packages]</code> — package cards with checkout buttons</li>
			<li><code>[studio_compare]</code> — package comparison table</li>
			<li><code>[studio_upgrades]</code> — add-on list</li>
			<li><code>[studio_concept_request industry="restaurant"]</code> — “Request a Free Creative Concept” form</li>
			<li><code>[studio_project_tracker]</code> — customer project status</li>
		</ul>
	</div>
	<?php
}
