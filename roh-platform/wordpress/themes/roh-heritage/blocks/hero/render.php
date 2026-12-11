<?php
/**
 * Hero. With a configured video: muted, paused under reduced motion, with
 * pause and mute controls and an honesty caption unless isDocumentary.
 * Without a video: a CSS-only typographic title sequence. Never claims footage exists.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_video  = (string) ( $attributes['videoSrc'] ?? '' );
$roh_poster = (string) ( $attributes['poster'] ?? '' );
$roh_is_doc = ! empty( $attributes['isDocumentary'] );
if ( '' === $roh_video ) {
	$roh_video  = (string) get_theme_mod( 'roh_hero_video_src', '' );
	$roh_poster = '' !== $roh_poster ? $roh_poster : (string) get_theme_mod( 'roh_hero_poster', '' );
	$roh_is_doc = $roh_is_doc || (bool) get_theme_mod( 'roh_hero_is_documentary', false );
}
$roh_eyebrow  = '' !== ( $attributes['eyebrow'] ?? '' ) ? $attributes['eyebrow'] : __( 'ROH — Relics of Humanity · The world is our archive', 'roh-heritage' );
$roh_headline = '' !== ( $attributes['headline'] ?? '' ) ? $attributes['headline'] : __( 'Wear the culture. Fund the journey.', 'roh-heritage' );
$roh_slogan   = '' !== ( $attributes['slogan'] ?? '' ) ? $attributes['slogan'] : __( 'Heritage streetwear that funds documentary expeditions to the artisans, kitchens and workshops keeping human craft alive.', 'roh-heritage' );
$roh_exps     = roh_theme_expeditions();
$roh_has_video = '' !== $roh_video && wp_http_validate_url( $roh_video );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-hero alignfull ' . ( $roh_has_video ? 'roh-hero--video' : 'roh-hero--type' ), 'aria-labelledby' => 'roh-hero-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> data-roh-hero>
	<div class="roh-hero__stage" aria-hidden="true">
		<?php if ( $roh_has_video ) : ?>
			<video class="roh-hero__video" muted loop playsinline preload="metadata"<?php echo '' !== $roh_poster ? ' poster="' . esc_url( $roh_poster ) . '"' : ''; ?>>
				<source src="<?php echo esc_url( $roh_video ); ?>">
			</video>
		<?php else : ?>
			<span class="roh-hero__mark">ROH</span>
			<span class="roh-hero__scan"></span>
			<span class="roh-hero__frame"></span>
		<?php endif; ?>
		<span class="roh-hero__grain"></span>
		<span class="roh-hero__vignette"></span>
	</div>

	<div class="roh-hero__content">
		<p class="roh-eyebrow roh-hero__eyebrow"><?php echo esc_html( $roh_eyebrow ); ?></p>
		<h1 id="roh-hero-title" class="roh-hero__title"><?php echo esc_html( $roh_headline ); ?></h1>
		<p class="roh-hero__lede"><?php echo esc_html( $roh_slogan ); ?></p>
		<p class="roh-hero__journal"><?php esc_html_e( 'Every relic has a story.', 'roh-heritage' ); ?></p>
		<div class="roh-hero__actions">
			<?php echo roh_theme_button( roh_theme_url( 'map' ), __( 'Explore the expeditions', 'roh-heritage' ), 'primary' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php echo roh_theme_button( roh_theme_url( 'shop' ), __( 'Shop the collections', 'roh-heritage' ), 'ghost' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</div>
	</div>

	<?php if ( ! empty( $roh_exps ) ) : ?>
		<ol class="roh-hero__coords" aria-label="<?php esc_attr_e( 'Expedition destinations (proposed)', 'roh-heritage' ); ?>">
			<?php foreach ( $roh_exps as $roh_e ) : ?>
				<li>
					<span class="roh-hero__coords-no"><?php echo esc_html( $roh_e['number'] ); ?></span>
					<span class="roh-hero__coords-t"><?php echo esc_html( $roh_e['title'] ); ?></span>
					<span class="roh-hero__coords-ll"><?php echo esc_html( sprintf( '%.2f°%s %.2f°%s', abs( $roh_e['lat'] ), $roh_e['lat'] >= 0 ? 'N' : 'S', abs( $roh_e['lng'] ), $roh_e['lng'] >= 0 ? 'E' : 'W' ) ); ?></span>
					<span class="roh-hero__coords-c"><?php echo esc_html( $roh_e['country'] ); ?></span>
				</li>
			<?php endforeach; ?>
		</ol>
	<?php endif; ?>

	<?php if ( $roh_has_video ) : ?>
		<div class="roh-hero__controls">
			<button type="button" class="roh-hero__ctl" data-roh-hero-play aria-pressed="false" data-label-play="<?php esc_attr_e( 'Play video', 'roh-heritage' ); ?>" data-label-pause="<?php esc_attr_e( 'Pause video', 'roh-heritage' ); ?>"><?php esc_html_e( 'Pause video', 'roh-heritage' ); ?></button>
			<button type="button" class="roh-hero__ctl" data-roh-hero-mute aria-pressed="true" data-label-mute="<?php esc_attr_e( 'Mute', 'roh-heritage' ); ?>" data-label-unmute="<?php esc_attr_e( 'Unmute', 'roh-heritage' ); ?>"><?php esc_html_e( 'Unmute', 'roh-heritage' ); ?></button>
		</div>
		<?php if ( ! $roh_is_doc ) : ?>
			<p class="roh-label roh-label--ai roh-hero__caption" role="note"><?php esc_html_e( 'AI-generated concept — not documentary footage', 'roh-heritage' ); ?></p>
		<?php endif; ?>
	<?php else : ?>
		<p class="roh-hero__note"><?php esc_html_e( 'Title sequence · No documentary footage has been filmed yet', 'roh-heritage' ); ?></p>
	<?php endif; ?>
</section>
