<?php
/**
 * Six-act documentary structure (ACT I–VI) for an episode.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_slug  = (string) ( $attributes['episodeSlug'] ?? '' );
$roh_route = roh_theme_route();
if ( '' === $roh_slug && ! empty( $roh_route['episode'] ) ) {
	$roh_slug = (string) $roh_route['episode'];
}
if ( '' === $roh_slug && is_singular( 'roh_episode' ) ) {
	$roh_slug = (string) get_post_field( 'post_name', get_the_ID() );
}
$roh_ep = null;
foreach ( roh_theme_episodes() as $roh_candidate ) {
	if ( '' !== $roh_slug && $roh_candidate['slug'] === $roh_slug ) {
		$roh_ep = $roh_candidate;
	}
}
if ( ! $roh_ep ) {
	$roh_eid = roh_theme_current_expedition_id( (string) ( $attributes['expeditionId'] ?? '' ) );
	$roh_ep  = '' !== $roh_eid ? roh_theme_episode_for( $roh_eid ) : null;
}
if ( ! $roh_ep ) {
	return;
}
$roh_as_page = ! empty( $attributes['asPage'] );
$roh_e       = roh_theme_expedition( $roh_ep['expedition_id'] );
$roh_tid     = wp_unique_id( 'roh-acts-' );
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-acts' . ( $roh_as_page ? ' roh-acts--page alignfull' : '' ), 'aria-labelledby' => $roh_tid ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ?? array() ) ); ?>">
	<div class="<?php echo $roh_as_page ? 'roh-inner' : ''; ?>">
		<?php if ( $roh_as_page ) : ?>
			<p class="roh-eyebrow"><?php echo esc_html( sprintf( /* translators: %03d: episode number */ __( 'Documentary series · Episode %03d', 'roh-heritage' ), $roh_ep['episode_number'] ) ); ?></p>
			<h1 id="<?php echo esc_attr( $roh_tid ); ?>" class="roh-acts__title"><?php echo esc_html( $roh_ep['title'] ); ?></h1>
		<?php else : ?>
			<?php echo roh_theme_section_head( sprintf( /* translators: %03d: episode number */ __( 'The film · Episode %03d', 'roh-heritage' ), $roh_ep['episode_number'] ), __( 'Six acts', 'roh-heritage' ), 'h2', $roh_tid ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		<?php endif; ?>
		<p class="roh-acts__status">
			<?php echo roh_theme_badge( sprintf( /* translators: %s: status */ __( 'Production: %s', 'roh-heritage' ), ucfirst( str_replace( '_', ' ', $roh_ep['production_status'] ) ) ), 'production' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php if ( '' !== $roh_ep['notice'] ) : ?>
				<span class="roh-acts__notice"><?php echo esc_html( $roh_ep['notice'] ); ?></span>
			<?php endif; ?>
		</p>
		<?php if ( roh_theme_episode_released( $roh_ep ) ) : ?>
			<div class="roh-doc__player">
				<iframe loading="lazy" title="<?php echo esc_attr( $roh_ep['title'] ); ?>" src="<?php echo esc_url( 'https://www.youtube-nocookie.com/embed/' . rawurlencode( (string) $roh_ep['youtube_video_id'] ) ); ?>" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>
			</div>
		<?php endif; ?>
		<ol class="roh-acts__list">
			<?php foreach ( $roh_ep['acts'] as $roh_act ) : ?>
				<li class="roh-acts__act">
					<span class="roh-acts__numeral"><?php echo esc_html( sprintf( /* translators: %s: roman numeral */ __( 'Act %s', 'roh-heritage' ), (string) ( $roh_act['numeral'] ?? '' ) ) ); ?></span>
					<h3 class="roh-acts__name"><?php echo esc_html( (string) ( $roh_act['title'] ?? '' ) ); ?></h3>
					<p class="roh-acts__summary"><?php echo esc_html( (string) ( $roh_act['summary'] ?? '' ) ); ?></p>
				</li>
			<?php endforeach; ?>
		</ol>
		<?php if ( $roh_as_page && $roh_e ) : ?>
			<p class="roh-acts__links">
				<?php echo roh_theme_button( $roh_e['url'], sprintf( /* translators: %s: expedition title */ __( 'Expedition: %s', 'roh-heritage' ), $roh_e['title'] ), 'ghost' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<?php echo roh_theme_button( roh_theme_url( 'shop', $roh_e['collection_slug'] ), __( 'Fund this film — shop the collection', 'roh-heritage' ), 'primary' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</p>
		<?php endif; ?>
	</div>
</section>
