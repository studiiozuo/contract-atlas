<?php
/**
 * The visual production pipeline.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_stages = array(
	array( __( 'Concept', 'zuo-universe' ), __( 'Premise, audience and the single image the episode must earn.', 'zuo-universe' ) ),
	array( __( 'Script', 'zuo-universe' ), __( 'Beat sheet and dialogue timed to the target runtime.', 'zuo-universe' ) ),
	array( __( 'Character References', 'zuo-universe' ), __( 'Locked reference sheets: turnarounds, palette, expressions.', 'zuo-universe' ) ),
	array( __( 'Storyboard', 'zuo-universe' ), __( 'Shot list with framing, lens and motion notes.', 'zuo-universe' ) ),
	array( __( 'AI Generation', 'zuo-universe' ), __( 'Frames and motion generated against the references.', 'zuo-universe' ) ),
	array( __( 'Editing', 'zuo-universe' ), __( 'Assembly, pacing and continuity fixes.', 'zuo-universe' ) ),
	array( __( 'Sound', 'zuo-universe' ), __( 'Voice, music and effects mixed to picture.', 'zuo-universe' ) ),
	array( __( 'Quality Control', 'zuo-universe' ), __( 'Character consistency, artefacts, captions, loudness.', 'zuo-universe' ) ),
	array( __( 'Distribution', 'zuo-universe' ), __( 'Masters, cut-downs and platform delivery.', 'zuo-universe' ) ),
);
?>
<section id="pipeline" class="zuo-section zuo-wrap" aria-labelledby="zuo-pipeline-title">
	<?php zuo_heading( __( 'Production pipeline', 'zuo-universe' ), __( 'Concept to distribution', 'zuo-universe' ), 'h2', 'zuo-pipeline-title' ); ?>
	<?php zuo_island_open( 'pipeline', array(), 'zuo-pipeline' ); ?>
	<ol class="zuo-pipeline__list">
		<?php foreach ( $zuo_stages as $zuo_i => $zuo_s ) : ?>
			<li class="zuo-pipeline__stage" data-reveal>
				<span class="zuo-pipeline__n" aria-hidden="true"><?php echo esc_html( sprintf( '%02d', $zuo_i + 1 ) ); ?></span>
				<strong><?php echo esc_html( $zuo_s[0] ); ?></strong>
				<span><?php echo esc_html( $zuo_s[1] ); ?></span>
			</li>
		<?php endforeach; ?>
	</ol>
	<?php zuo_island_close(); ?>
</section>
