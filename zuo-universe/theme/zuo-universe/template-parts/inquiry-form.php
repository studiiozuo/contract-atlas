<?php
/**
 * Inquiry form. Posts to admin-post.php without JavaScript; the island
 * submits to the REST endpoint and shows inline validation.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_paths = zuo_choices( 'inquiry_path' );
// phpcs:disable WordPress.Security.NonceVerification -- display-only query args.
$zuo_path  = isset( $_GET['path'] ) ? sanitize_key( wp_unslash( $_GET['path'] ) ) : (string) ( $args['path'] ?? 'hire' );
$zuo_sent  = isset( $_GET['inquiry'] ) && 'sent' === $_GET['inquiry'];
$zuo_error = isset( $_GET['inquiry_error'] ) ? sanitize_text_field( wp_unslash( $_GET['inquiry_error'] ) ) : '';
// phpcs:enable
if ( ! isset( $zuo_paths[ $zuo_path ] ) ) {
	$zuo_path = 'hire';
}
$zuo_services = array(
	__( 'Custom WordPress development', 'zuo-universe' ),
	__( 'Immersive 3D website', 'zuo-universe' ),
	__( 'AI-powered lead generation', 'zuo-universe' ),
	__( 'Business automation / AI agents', 'zuo-universe' ),
	__( 'Digital marketing systems', 'zuo-universe' ),
	__( 'E-commerce development', 'zuo-universe' ),
	__( 'Creative branding', 'zuo-universe' ),
	__( 'Animated episode or series', 'zuo-universe' ),
	__( 'Employment opportunity', 'zuo-universe' ),
	__( 'Investment or partnership', 'zuo-universe' ),
	__( 'Other', 'zuo-universe' ),
);
$zuo_uid = wp_unique_id( 'zuo-inq-' );
?>
<div id="inquiry" class="zuo-inquiry">
	<?php if ( $zuo_sent ) : ?>
		<p class="zuo-notice zuo-notice--ok" role="status"><?php esc_html_e( 'Thank you — your message has been received. I read every inquiry personally.', 'zuo-universe' ); ?></p>
	<?php elseif ( $zuo_error ) : ?>
		<p class="zuo-notice zuo-notice--error" role="alert"><?php echo esc_html( $zuo_error ); ?></p>
	<?php endif; ?>
	<?php zuo_island_open( 'inquiry', array( 'path' => $zuo_path ), 'zuo-inquiry__island' ); ?>
	<form class="zuo-form" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" novalidate>
		<input type="hidden" name="action" value="zuo_inquiry">
		<input type="hidden" name="zuo_t" value="<?php echo esc_attr( zuo_form_token() ); ?>">
		<input type="hidden" name="source" value="<?php echo esc_url( home_url( add_query_arg( array() ) ) ); ?>">
		<fieldset class="zuo-form__paths">
			<legend class="zuo-kicker"><?php esc_html_e( 'What would you like to do?', 'zuo-universe' ); ?></legend>
			<?php foreach ( $zuo_paths as $zuo_k => $zuo_l ) : ?>
				<?php if ( 'website' === $zuo_k && 'website' !== $zuo_path ) { continue; } ?>
				<label class="zuo-chip"><input type="radio" name="pathway" value="<?php echo esc_attr( $zuo_k ); ?>" <?php checked( $zuo_path, $zuo_k ); ?> required> <span><?php echo esc_html( $zuo_l ); ?></span></label>
			<?php endforeach; ?>
		</fieldset>
		<div class="zuo-form__grid">
			<p class="zuo-field"><label for="<?php echo esc_attr( $zuo_uid ); ?>-name"><?php esc_html_e( 'Name', 'zuo-universe' ); ?> <span aria-hidden="true">*</span></label>
				<input id="<?php echo esc_attr( $zuo_uid ); ?>-name" name="name" type="text" autocomplete="name" required minlength="2" maxlength="120"></p>
			<p class="zuo-field"><label for="<?php echo esc_attr( $zuo_uid ); ?>-email"><?php esc_html_e( 'Email', 'zuo-universe' ); ?> <span aria-hidden="true">*</span></label>
				<input id="<?php echo esc_attr( $zuo_uid ); ?>-email" name="email" type="email" autocomplete="email" required maxlength="190"></p>
			<p class="zuo-field"><label for="<?php echo esc_attr( $zuo_uid ); ?>-company"><?php esc_html_e( 'Company (optional)', 'zuo-universe' ); ?></label>
				<input id="<?php echo esc_attr( $zuo_uid ); ?>-company" name="company" type="text" autocomplete="organization" maxlength="160"></p>
			<p class="zuo-field"><label for="<?php echo esc_attr( $zuo_uid ); ?>-service"><?php esc_html_e( 'Service', 'zuo-universe' ); ?></label>
				<select id="<?php echo esc_attr( $zuo_uid ); ?>-service" name="service">
					<?php foreach ( $zuo_services as $zuo_sv ) : ?><option><?php echo esc_html( $zuo_sv ); ?></option><?php endforeach; ?>
				</select></p>
			<p class="zuo-field"><label for="<?php echo esc_attr( $zuo_uid ); ?>-budget"><?php esc_html_e( 'Budget range', 'zuo-universe' ); ?></label>
				<select id="<?php echo esc_attr( $zuo_uid ); ?>-budget" name="budget">
					<?php foreach ( zuo_choices( 'budget' ) as $zuo_k => $zuo_l ) : ?><option value="<?php echo esc_attr( $zuo_k ); ?>"><?php echo esc_html( $zuo_l ); ?></option><?php endforeach; ?>
				</select></p>
			<p class="zuo-field zuo-field--wide"><label for="<?php echo esc_attr( $zuo_uid ); ?>-message"><?php esc_html_e( 'Project description', 'zuo-universe' ); ?> <span aria-hidden="true">*</span></label>
				<textarea id="<?php echo esc_attr( $zuo_uid ); ?>-message" name="message" rows="6" required minlength="20" maxlength="5000"></textarea></p>
			<p class="zuo-hp" aria-hidden="true"><label><?php esc_html_e( 'Leave this empty', 'zuo-universe' ); ?> <input type="text" name="website_url" tabindex="-1" autocomplete="off"></label></p>
		</div>
		<p class="zuo-field zuo-field--check"><label><input type="checkbox" name="consent" value="1" required> <span><?php echo esc_html( zuo_opt( 'privacy_note' ) ); ?></span></label></p>
		<button class="zuo-btn" type="submit"><?php esc_html_e( 'Send inquiry', 'zuo-universe' ); ?></button>
	</form>
	<?php zuo_island_close(); ?>
</div>
