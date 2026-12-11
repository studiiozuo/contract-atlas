<?php
/**
 * Expedition Passport sign-up. Posts JSON to /wp-json/roh/v1/passport/signup
 * with a wp_rest nonce. If the route is not registered (passport plugin
 * inactive) the form is shown disabled with an explanation; if the request
 * fails at runtime, passport.js reports that nothing was stored.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_route_ok = false;
if ( function_exists( 'rest_get_server' ) ) {
	$roh_routes   = rest_get_server()->get_routes( 'roh/v1' );
	$roh_route_ok = isset( $roh_routes['/roh/v1/passport/signup'] );
}
$roh_uid     = wp_unique_id( 'roh-signup-' );
$roh_heading = '' !== ( $attributes['heading'] ?? '' ) ? (string) $attributes['heading'] : __( 'Carry the Expedition Passport', 'roh-heritage' );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-signup alignfull', 'aria-labelledby' => $roh_uid . '-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner roh-signup__grid">
		<div class="roh-signup__copy">
			<?php echo roh_theme_section_head( __( 'Community · Expedition Passport', 'roh-heritage' ), $roh_heading, 'h2', $roh_uid . '-title' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<p><?php esc_html_e( 'Collect a stamp for every expedition you help fund, follow milestones as they unlock, and get field notes when an episode moves into production. Stamps are issued only for settled, non-refunded orders.', 'roh-heritage' ); ?></p>
			<p class="roh-hand"><?php esc_html_e( 'Field notes, not spam. Unsubscribe any time.', 'roh-heritage' ); ?></p>
		</div>
		<form class="roh-signup__form" data-roh-signup
			action="<?php echo esc_url( rest_url( 'roh/v1/passport/signup' ) ); ?>" method="post"
			data-nonce="<?php echo esc_attr( wp_create_nonce( 'wp_rest' ) ); ?>"
			data-i18n="<?php echo esc_attr( (string) wp_json_encode( array(
				'closed'   => __( 'Passport sign-up is not open yet. Nothing was submitted.', 'roh-heritage' ),
				'email'    => __( 'Please enter a valid email address.', 'roh-heritage' ),
				'consent'  => __( 'Please tick at least one consent box so we know which emails you want.', 'roh-heritage' ),
				'sending'  => __( 'Sending…', 'roh-heritage' ),
				'ok'       => __( 'Check your inbox to confirm your passport.', 'roh-heritage' ),
				'missing'  => __( 'Passport sign-up is not available right now. Nothing was stored.', 'roh-heritage' ),
				'failed'   => __( 'Sign-up failed. Nothing was stored — please try again later.', 'roh-heritage' ),
				'network'  => __( 'Network error. Nothing was stored — please try again later.', 'roh-heritage' ),
			) ) ); ?>"
			data-available="<?php echo $roh_route_ok ? '1' : '0'; ?>" novalidate>
			<?php if ( ! $roh_route_ok ) : ?>
				<p class="roh-signup__closed" role="note"><?php esc_html_e( 'Passport sign-up is not open yet. This form is disabled and nothing will be submitted or stored.', 'roh-heritage' ); ?></p>
			<?php endif; ?>
			<fieldset <?php echo $roh_route_ok ? '' : 'disabled'; ?>>
				<legend class="screen-reader-text"><?php esc_html_e( 'Passport sign-up', 'roh-heritage' ); ?></legend>
				<label class="roh-field" for="<?php echo esc_attr( $roh_uid ); ?>-email">
					<span class="roh-field__label"><?php esc_html_e( 'Email address', 'roh-heritage' ); ?></span>
					<input id="<?php echo esc_attr( $roh_uid ); ?>-email" type="email" name="email" autocomplete="email" required aria-describedby="<?php echo esc_attr( $roh_uid ); ?>-status">
				</label>
				<fieldset class="roh-signup__consent">
					<legend class="roh-field__label"><?php esc_html_e( 'Email consent — choose at least one', 'roh-heritage' ); ?></legend>
					<label class="roh-check">
						<input type="checkbox" name="expedition_updates" value="1">
						<span><?php esc_html_e( 'Yes, email me expedition and milestone updates.', 'roh-heritage' ); ?></span>
					</label>
					<label class="roh-check">
						<input type="checkbox" name="documentary_releases" value="1">
						<span><?php esc_html_e( 'Yes, email me when documentary episodes are released.', 'roh-heritage' ); ?></span>
					</label>
					<p class="roh-signup__fine"><?php esc_html_e( 'We send a confirmation email first (double opt-in). You can withdraw consent at any time.', 'roh-heritage' ); ?></p>
				</fieldset>
				<div class="roh-hp" aria-hidden="true"><label><?php esc_html_e( 'Leave this field empty', 'roh-heritage' ); ?><input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
				<button class="roh-btn roh-btn--primary" type="submit"><?php esc_html_e( 'Issue my passport', 'roh-heritage' ); ?></button>
			</fieldset>
			<p class="roh-signup__status" id="<?php echo esc_attr( $roh_uid ); ?>-status" role="status" aria-live="polite"></p>
			<p class="roh-signup__privacy"><?php esc_html_e( 'We store your email and consent record only. See the privacy policy linked in the footer.', 'roh-heritage' ); ?></p>
		</form>
	</div>
</section>
