<?php
/**
 * Passport page body. Delegates to roh-passport's roh_passport_render() when the
 * plugin is active (stamps, sign-up, votes); otherwise explains the feature and
 * shows the theme sign-up block, which degrades to a disabled form.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_plugin = function_exists( 'roh_passport_render' );
$roh_login  = wp_login_url( roh_theme_url( 'passport' ) );
$roh_sections = array(
	'milestones' => array( __( 'My milestones', 'roh-heritage' ), __( 'Follow the funding milestones of every expedition you have supported. Milestones count settled expedition allocation only.', 'roh-heritage' ) ),
	'collector'  => array( __( 'Collector profile', 'roh-heritage' ), __( 'Your stamps, the collections you own and the films you helped fund. Stamps are issued only for settled, non-refunded orders.', 'roh-heritage' ) ),
	'vote'       => array( __( 'Vote on future expeditions', 'roh-heritage' ), __( 'Passport holders can vote on proposed destinations. Votes guide research priorities; they do not commit ROH to travel, and every destination still needs safety, legal and owner approval.', 'roh-heritage' ) ),
);
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-passport-panel' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php if ( $roh_plugin ) : ?>
		<div class="roh-passport-panel__plugin">
			<?php echo roh_passport_render(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- plugin escapes its own output. ?>
		</div>
	<?php endif; ?>
	<div class="roh-passport-panel__sections">
		<?php foreach ( $roh_sections as $roh_id => $roh_s ) : ?>
			<section id="<?php echo esc_attr( $roh_id ); ?>" class="roh-passport-panel__section" aria-labelledby="roh-pp-<?php echo esc_attr( $roh_id ); ?>">
				<h2 id="roh-pp-<?php echo esc_attr( $roh_id ); ?>" class="roh-h3"><?php echo esc_html( $roh_s[0] ); ?></h2>
				<p><?php echo esc_html( $roh_s[1] ); ?></p>
				<?php if ( ! is_user_logged_in() ) : ?>
					<p><a href="<?php echo esc_url( $roh_login ); ?>"><?php esc_html_e( 'Log in to view yours', 'roh-heritage' ); ?></a></p>
				<?php endif; ?>
			</section>
		<?php endforeach; ?>
	</div>
	<?php if ( ! $roh_plugin ) : ?>
		<?php echo render_block( array( 'blockName' => 'roh/passport-cta', 'attrs' => array(), 'innerBlocks' => array(), 'innerHTML' => '', 'innerContent' => array() ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<?php endif; ?>
</div>
