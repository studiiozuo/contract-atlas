<?php
/**
 * How ROH works — six steps with honest funding and scheduling language.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_exps = roh_theme_expeditions();
$roh_bp   = (int) ( $roh_exps[0]['allocation_pct'] ?? 7000 );
$roh_pct  = rtrim( rtrim( number_format( $roh_bp / 100, 2, '.', '' ), '0' ), '.' ) . '%';
$roh_steps = array(
	array( 'I', __( 'Discover', 'roh-heritage' ), __( 'Explore a living tradition through our research dossiers, the expedition map and the planned films. Every cultural claim stays marked provisional until it has been reviewed.', 'roh-heritage' ) ),
	array( 'II', __( 'Wear', 'roh-heritage' ), __( 'Choose a heritage garment from the collection tied to that expedition. Each product carries its expedition number.', 'roh-heritage' ) ),
	array(
		'III',
		__( 'Fund', 'roh-heritage' ),
		sprintf(
			/* translators: %s: percentage, e.g. 70% */
			__( 'Only the stated eligible portion — %s of the net merchandise contribution (sale price minus production, fulfilment, payment fees, taxes and refunds) — is allocated to that collection’s expedition, and only after the order has settled. It is not the full sale price.', 'roh-heritage' ),
			$roh_pct
		),
	),
	array( 'IV', __( 'Travel', 'roh-heritage' ), __( 'Reaching a funding milestone makes an expedition eligible for review — it does not book anything. Travel requires owner approval plus safety, legal and insurance checks. All schedules are conditional and can be delayed or paused.', 'roh-heritage' ) ),
	array( 'V', __( 'Document', 'roh-heritage' ), __( 'Film the people, process and challenges of the craft — with informed consent — in a six-act documentary episode.', 'roh-heritage' ) ),
	array( 'VI', __( 'Preserve', 'roh-heritage' ), __( 'Publish the research archive and offer authentic relics only once maker consent and provenance have been verified.', 'roh-heritage' ) ),
);
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-how alignfull', 'aria-labelledby' => 'roh-how-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner">
		<?php echo roh_theme_section_head( __( 'How ROH works', 'roh-heritage' ), __( 'From human hands to human history', 'roh-heritage' ), 'h2', 'roh-how-title' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<ol class="roh-how__steps">
			<?php foreach ( $roh_steps as $roh_s ) : ?>
				<li class="roh-how__step">
					<span class="roh-how__no" aria-hidden="true"><?php echo esc_html( $roh_s[0] ); ?></span>
					<h3 class="roh-how__title"><?php echo esc_html( $roh_s[1] ); ?></h3>
					<p class="roh-how__text"><?php echo esc_html( $roh_s[2] ); ?></p>
				</li>
			<?php endforeach; ?>
		</ol>
		<p class="roh-how__more"><a href="<?php echo esc_url( roh_theme_url( 'mission' ) ); ?>"><?php esc_html_e( 'Read the full funding model and our commitments', 'roh-heritage' ); ?></a></p>
	</div>
</section>
