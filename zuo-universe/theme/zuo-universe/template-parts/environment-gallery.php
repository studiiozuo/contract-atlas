<?php
/**
 * The Intellectual Property Gallery.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_chars  = zuo_items( 'zuo_character' );
$zuo_series = zuo_items( 'zuo_series' );
?>
<?php zuo_render_module( 'merch' ); ?>

<section id="characters" class="zuo-section zuo-wrap" aria-labelledby="zuo-chars-title">
	<?php zuo_heading( __( 'Original characters', 'zuo-universe' ), __( 'Character systems', 'zuo-universe' ), 'h2', 'zuo-chars-title' ); ?>
	<?php if ( $zuo_chars ) : ?>
		<div class="zuo-grid zuo-grid--3">
			<?php foreach ( $zuo_chars as $zuo_c ) : ?>
				<?php zuo_card( $zuo_c, array( 'kicker' => (string) zuo_field( $zuo_c->ID, 'role' ) ) ); ?>
			<?php endforeach; ?>
		</div>
	<?php else : ?>
		<div class="zuo-panel zuo-empty"><p><?php esc_html_e( 'Character profiles and reference sheets will be published here from founder-supplied artwork.', 'zuo-universe' ); ?></p></div>
	<?php endif; ?>
</section>

<section id="ip-register" class="zuo-section zuo-wrap" aria-labelledby="zuo-ip-title">
	<?php zuo_heading( __( 'Ownership', 'zuo-universe' ), __( 'IP register', 'zuo-universe' ), 'h2', 'zuo-ip-title' ); ?>
	<div class="zuo-table-wrap">
		<table class="zuo-table">
			<thead><tr><th scope="col"><?php esc_html_e( 'Property', 'zuo-universe' ); ?></th><th scope="col"><?php esc_html_e( 'Status', 'zuo-universe' ); ?></th><th scope="col"><?php esc_html_e( 'Ownership', 'zuo-universe' ); ?></th></tr></thead>
			<tbody>
				<?php foreach ( array_merge( $zuo_series, zuo_items( 'zuo_merch' ) ) as $zuo_p ) : ?>
					<tr><th scope="row"><a href="<?php echo esc_url( get_permalink( $zuo_p ) ); ?>"><?php echo esc_html( get_the_title( $zuo_p ) ); ?></a></th><td><?php echo zuo_status_badge( (string) zuo_field( $zuo_p->ID, 'status' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?></td><td><?php echo esc_html( (string) zuo_field( $zuo_p->ID, 'ownership' ) ); ?></td></tr>
				<?php endforeach; ?>
			</tbody>
		</table>
	</div>
	<p class="zuo-muted zuo-small"><?php esc_html_e( 'No ownership is claimed over third-party characters or franchises. Adaptations of public-domain works are labelled as such.', 'zuo-universe' ); ?></p>
</section>
