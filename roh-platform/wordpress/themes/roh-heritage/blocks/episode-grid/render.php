<?php
/**
 * Films index (?type=trailers|behind-the-scenes, default documentary series).
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_type = isset( $_GET['type'] ) ? sanitize_key( wp_unslash( $_GET['type'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
if ( ! in_array( $roh_type, array( 'trailers', 'behind-the-scenes' ), true ) ) {
	$roh_type = '';
}
$roh_tabs = array(
	''                  => __( 'Documentary series', 'roh-heritage' ),
	'trailers'          => __( 'Trailers', 'roh-heritage' ),
	'behind-the-scenes' => __( 'Behind the scenes', 'roh-heritage' ),
);
$roh_eps = roh_theme_episodes();
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-index' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<nav class="roh-tabs" aria-label="<?php esc_attr_e( 'Film types', 'roh-heritage' ); ?>">
		<ul>
			<?php foreach ( $roh_tabs as $roh_key => $roh_label ) : ?>
				<li><a class="roh-tabs__link" href="<?php echo esc_url( roh_theme_url( 'films', (string) $roh_key ) ); ?>"<?php echo $roh_key === $roh_type ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $roh_label ); ?></a></li>
			<?php endforeach; ?>
		</ul>
	</nav>

	<?php if ( 'trailers' === $roh_type ) : ?>
		<?php $roh_trailers = array_filter( $roh_eps, static fn( $e ) => ! empty( $e['trailer_youtube_id'] ) ); ?>
		<?php if ( empty( $roh_trailers ) ) : ?>
			<p class="roh-empty"><?php esc_html_e( 'No trailers have been published yet. Any trailer made with AI-generated imagery will be captioned "AI-generated concept — not documentary footage".', 'roh-heritage' ); ?></p>
		<?php else : ?>
			<ul class="roh-film-cards">
				<?php foreach ( $roh_trailers as $roh_ep ) : ?>
					<li class="roh-film-card">
						<div class="roh-doc__player"><iframe loading="lazy" title="<?php echo esc_attr( $roh_ep['title'] ); ?>" src="<?php echo esc_url( 'https://www.youtube-nocookie.com/embed/' . rawurlencode( (string) $roh_ep['trailer_youtube_id'] ) ); ?>" allowfullscreen></iframe></div>
						<h2 class="roh-film-card__title"><?php echo esc_html( $roh_ep['title'] ); ?></h2>
						<?php if ( false !== $roh_ep['trailer_is_ai_generated'] ) : ?>
							<p class="roh-label roh-label--ai"><?php esc_html_e( 'AI-generated concept — not documentary footage', 'roh-heritage' ); ?></p>
						<?php endif; ?>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	<?php elseif ( 'behind-the-scenes' === $roh_type ) : ?>
		<p class="roh-empty"><?php esc_html_e( 'No behind-the-scenes material yet. Research and pre-production notes will appear here as each expedition reaches its milestones.', 'roh-heritage' ); ?></p>
	<?php elseif ( empty( $roh_eps ) ) : ?>
		<p class="roh-empty"><?php esc_html_e( 'No episodes are planned yet.', 'roh-heritage' ); ?></p>
	<?php else : ?>
		<ul class="roh-film-cards">
			<?php foreach ( $roh_eps as $roh_ep ) : ?>
				<?php $roh_e = roh_theme_expedition( $roh_ep['expedition_id'] ); ?>
				<li class="roh-film-card" style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ?? array() ) ); ?>">
					<p class="roh-film-card__no"><?php echo esc_html( sprintf( 'EP %03d', $roh_ep['episode_number'] ) ); ?> <?php echo roh_theme_badge( ucfirst( str_replace( '_', ' ', $roh_ep['production_status'] ) ), 'production' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
					<h2 class="roh-film-card__title"><a href="<?php echo esc_url( $roh_ep['url'] ); ?>"><?php echo esc_html( preg_replace( '/^.*?:\s*/', '', $roh_ep['title'] ) ); ?></a></h2>
					<p class="roh-film-card__acts"><?php echo esc_html( implode( ' · ', array_map( static fn( $a ) => (string) ( $a['title'] ?? '' ), $roh_ep['acts'] ) ) ); ?></p>
					<?php if ( '' !== $roh_ep['notice'] ) : ?>
						<p class="roh-film-card__notice"><?php echo esc_html( $roh_ep['notice'] ); ?></p>
					<?php endif; ?>
				</li>
			<?php endforeach; ?>
		</ul>
	<?php endif; ?>
</div>
