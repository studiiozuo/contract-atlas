<?php
/**
 * Settings → ROH Passport: manage the expedition proposal voting round.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', 'roh_passport_admin_menu' );
add_action( 'admin_post_roh_passport_save_proposals', 'roh_passport_save_proposals' );

/**
 * Capability required to edit proposals.
 */
function roh_passport_admin_cap(): string {
	return current_user_can( 'roh_manage_expeditions' ) ? 'roh_manage_expeditions' : 'manage_options';
}

/**
 * Menu.
 */
function roh_passport_admin_menu(): void {
	add_options_page( 'ROH Passport', 'ROH Passport', roh_passport_admin_cap(), 'roh-passport', 'roh_passport_admin_page' );
}

/**
 * Page.
 */
function roh_passport_admin_page(): void {
	if ( ! current_user_can( roh_passport_admin_cap() ) ) {
		wp_die( esc_html__( 'You do not have permission to access this page.', 'roh-passport' ) );
	}
	$data  = roh_passport_get_proposals();
	$lines = array();
	foreach ( $data['proposals'] as $p ) {
		$lines[] = $p['key'] . ' | ' . $p['title'] . ' | ' . $p['summary'];
	}
	$tally = roh_passport_vote_tally();
	?>
	<div class="wrap">
		<h1>ROH Expedition Passport</h1>
		<p><?php echo esc_html( ROH_PASSPORT_DISCLAIMER ); ?></p>
		<p>Shortcode: <code>[roh_passport]</code> · Block: <code>&lt;!-- wp:roh/passport /--&gt;</code></p>
		<?php if ( isset( $_GET['updated'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
			<div class="notice notice-success"><p>Saved.</p></div>
		<?php endif; ?>
		<h2>Future expedition proposals (community vote)</h2>
		<p>Proposals are ideas only. Destinations remain provisional until Archivist + owner review. Changing the round id starts a new round (one vote per user per round).</p>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="roh_passport_save_proposals">
			<?php wp_nonce_field( 'roh_passport_save_proposals' ); ?>
			<p><label>Round id <input name="round" value="<?php echo esc_attr( $data['round'] ); ?>" pattern="[a-z0-9_-]+"></label></p>
			<p><label><input type="checkbox" name="open" value="1" <?php checked( $data['open'] ); ?>> Voting open</label></p>
			<p><label>Proposals — one per line: <code>key | Title | Short summary</code><br>
			<textarea name="proposals" rows="8" cols="90"><?php echo esc_textarea( implode( "\n", $lines ) ); ?></textarea></label></p>
			<?php submit_button( 'Save proposals' ); ?>
		</form>
		<?php if ( $tally ) : ?>
			<h2>Current tally</h2>
			<table class="widefat striped"><thead><tr><th>Proposal</th><th>Votes</th></tr></thead><tbody>
			<?php foreach ( $tally as $key => $count ) : ?>
				<tr><td><?php echo esc_html( $key ); ?></td><td><?php echo (int) $count; ?></td></tr>
			<?php endforeach; ?>
			</tbody></table>
		<?php endif; ?>
	</div>
	<?php
}

/**
 * Save handler.
 */
function roh_passport_save_proposals(): void {
	if ( ! current_user_can( roh_passport_admin_cap() ) ) {
		wp_die( esc_html__( 'You do not have permission to do this.', 'roh-passport' ), 403 );
	}
	check_admin_referer( 'roh_passport_save_proposals' );
	$items = array();
	$raw   = isset( $_POST['proposals'] ) ? sanitize_textarea_field( wp_unslash( $_POST['proposals'] ) ) : '';
	foreach ( preg_split( '/\r?\n/', $raw ) as $line ) {
		$parts = array_map( 'trim', explode( '|', $line ) );
		if ( count( $parts ) >= 2 && '' !== $parts[0] && '' !== $parts[1] ) {
			$items[] = array(
				'key'     => sanitize_key( $parts[0] ),
				'title'   => sanitize_text_field( $parts[1] ),
				'summary' => sanitize_text_field( $parts[2] ?? '' ),
			);
		}
	}
	update_option(
		'roh_passport_proposals',
		array(
			'round'     => isset( $_POST['round'] ) ? sanitize_key( wp_unslash( $_POST['round'] ) ) : '',
			'open'      => ! empty( $_POST['open'] ),
			'proposals' => $items,
		),
		false
	);
	wp_safe_redirect( add_query_arg( 'updated', '1', admin_url( 'options-general.php?page=roh-passport' ) ) );
	exit;
}
