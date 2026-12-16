<?php
/**
 * Production economics calculator. Works without JavaScript (GET form,
 * server-side calculation); the island recalculates live.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_in = array();
foreach ( array( 'duration', 'hours', 'cost', 'revenue', 'episodes' ) as $zuo_k ) {
	// phpcs:ignore WordPress.Security.NonceVerification -- read-only calculator.
	if ( isset( $_GET[ 'econ_' . $zuo_k ] ) && is_numeric( $_GET[ 'econ_' . $zuo_k ] ) ) {
		$zuo_in[ $zuo_k ] = max( 0, min( 10000000, (float) $_GET[ 'econ_' . $zuo_k ] ) ); // phpcs:ignore WordPress.Security.NonceVerification
	}
}
$zuo_e  = zuo_economics( $zuo_in );
$zuo_p  = $zuo_e['inputs'];
$zuo_fields = array(
	'duration' => array( __( 'Episode duration', 'zuo-universe' ), __( 'seconds', 'zuo-universe' ), 1 ),
	'hours'    => array( __( 'Production time per episode', 'zuo-universe' ), __( 'hours', 'zuo-universe' ), 0.25 ),
	'cost'     => array( __( 'Direct production cost per episode', 'zuo-universe' ), 'USD', 1 ),
	'revenue'  => array( __( 'Revenue per commissioned episode', 'zuo-universe' ), 'USD', 1 ),
	'episodes' => array( __( 'Episodes per season', 'zuo-universe' ), __( 'episodes', 'zuo-universe' ), 1 ),
);
?>
<section id="economics" class="zuo-section zuo-wrap zuo-econ" aria-labelledby="zuo-econ-title">
	<?php zuo_heading( __( 'Production economics', 'zuo-universe' ), __( 'What a season costs to make', 'zuo-universe' ), 'h2', 'zuo-econ-title' ); ?>
	<p class="zuo-disclosure" role="note"><strong><?php esc_html_e( 'Self-reported / illustrative.', 'zuo-universe' ); ?></strong> <?php echo esc_html( $zuo_e['note'] ); ?></p>
	<?php zuo_island_open( 'economics', array( 'defaults' => $zuo_p ), 'zuo-econ__island' ); ?>
	<form class="zuo-econ__grid" method="get" action="#economics">
		<fieldset class="zuo-econ__inputs">
			<legend class="zuo-kicker"><?php esc_html_e( 'Assumptions — edit any value', 'zuo-universe' ); ?></legend>
			<?php foreach ( $zuo_fields as $zuo_k => $zuo_f ) : ?>
				<label class="zuo-field">
					<span class="zuo-field__label"><?php echo esc_html( $zuo_f[0] ); ?> <span class="zuo-muted">(<?php echo esc_html( $zuo_f[1] ); ?>)</span></span>
					<input type="number" name="econ_<?php echo esc_attr( $zuo_k ); ?>" value="<?php echo esc_attr( (string) $zuo_p[ $zuo_k ] ); ?>" min="0" step="<?php echo esc_attr( (string) $zuo_f[2] ); ?>" inputmode="decimal">
				</label>
			<?php endforeach; ?>
			<button class="zuo-btn zuo-btn--small" type="submit"><?php esc_html_e( 'Recalculate', 'zuo-universe' ); ?></button>
		</fieldset>
		<dl class="zuo-econ__out" aria-live="polite">
			<div><dt><?php esc_html_e( 'Total runtime', 'zuo-universe' ); ?></dt><dd><?php echo esc_html( zuo_format_seconds( $zuo_e['runtime_seconds'] ) ); ?></dd></div>
			<div><dt><?php esc_html_e( 'Estimated production hours', 'zuo-universe' ); ?></dt><dd><?php echo esc_html( number_format( $zuo_e['hours'], 1 ) ); ?> h</dd></div>
			<div><dt><?php esc_html_e( 'Direct production expenses', 'zuo-universe' ); ?></dt><dd><?php echo esc_html( zuo_money( $zuo_e['expenses'] ) ); ?></dd></div>
			<div><dt><?php esc_html_e( 'Potential revenue', 'zuo-universe' ); ?></dt><dd><?php echo esc_html( zuo_money( $zuo_e['revenue'] ) ); ?></dd></div>
			<div><dt><?php esc_html_e( 'Contribution before founder labour & overhead', 'zuo-universe' ); ?></dt><dd><?php echo esc_html( zuo_money( $zuo_e['contribution'] ) ); ?></dd></div>
			<div><dt><?php esc_html_e( 'Contribution margin', 'zuo-universe' ); ?></dt><dd><?php echo esc_html( number_format( $zuo_e['margin'] * 100, 1 ) ); ?>%</dd></div>
		</dl>
	</form>
	<?php zuo_island_close(); ?>
</section>
