<?php
/**
 * Featured documentary: latest released episode, or an honest "not yet released" state.
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_eps      = roh_theme_episodes();
$roh_released = array_values( array_filter( $roh_eps, 'roh_theme_episode_released' ) );
$roh_latest   = $roh_released ? end( $roh_released ) : null;
$roh_upcoming = array_values( array_filter( $roh_eps, static fn( $e ) => ! roh_theme_episode_released( $e ) ) );
$roh_teaser   = $roh_upcoming[0] ?? null;
$roh_youtube  = roh_theme_url( 'youtube' );
$roh_status_labels = array(
	'research'       => __( 'Research', 'roh-heritage' ),
	'pre_production' => __( 'Pre-production', 'roh-heritage' ),
	'filming'        => __( 'Filming', 'roh-heritage' ),
	'post_production' => __( 'Post-production', 'roh-heritage' ),
	'released'       => __( 'Released', 'roh-heritage' ),
);
?>
<section <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-section roh-doc alignfull', 'aria-labelledby' => 'roh-doc-title' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<div class="roh-inner roh-doc__grid">
		<div class="roh-doc__main">
			<?php echo roh_theme_section_head( __( 'Featured documentary', 'roh-heritage' ), __( 'Humanity is worth preserving', 'roh-heritage' ), 'h2', 'roh-doc-title' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php if ( $roh_latest ) : ?>
				<div class="roh-doc__player">
					<iframe loading="lazy" title="<?php echo esc_attr( $roh_latest['title'] ); ?>" src="<?php echo esc_url( 'https://www.youtube-nocookie.com/embed/' . rawurlencode( (string) $roh_latest['youtube_video_id'] ) ); ?>" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>
				</div>
				<h3 class="roh-doc__ep"><a href="<?php echo esc_url( $roh_latest['url'] ); ?>"><?php echo esc_html( $roh_latest['title'] ); ?></a></h3>
			<?php else : ?>
				<div class="roh-doc__slate" role="img" aria-label="<?php esc_attr_e( 'Empty film slate — no episode released yet', 'roh-heritage' ); ?>">
					<span class="roh-doc__slate-k"><?php esc_html_e( 'Reel 000', 'roh-heritage' ); ?></span>
					<span class="roh-doc__slate-v"><?php esc_html_e( 'No episode released yet', 'roh-heritage' ); ?></span>
					<span class="roh-doc__slate-n"><?php esc_html_e( 'Nothing has been filmed. Episodes are funded by the collections and filmed only after approval.', 'roh-heritage' ); ?></span>
				</div>
			<?php endif; ?>

			<?php if ( $roh_teaser ) : ?>
				<div class="roh-doc__teaser">
					<p class="roh-eyebrow"><?php esc_html_e( 'Up next', 'roh-heritage' ); ?></p>
					<h3 class="roh-doc__ep"><a href="<?php echo esc_url( $roh_teaser['url'] ); ?>"><?php echo esc_html( $roh_teaser['title'] ); ?></a></h3>
					<?php if ( '' !== $roh_teaser['notice'] ) : ?>
						<p class="roh-doc__notice"><?php echo esc_html( $roh_teaser['notice'] ); ?></p>
					<?php endif; ?>
				</div>
			<?php endif; ?>
		</div>

		<aside class="roh-doc__side" aria-labelledby="roh-doc-updates">
			<h3 id="roh-doc-updates" class="roh-doc__side-title"><?php esc_html_e( 'Production updates', 'roh-heritage' ); ?></h3>
			<?php if ( empty( $roh_eps ) ) : ?>
				<p><?php esc_html_e( 'No episodes are planned yet.', 'roh-heritage' ); ?></p>
			<?php else : ?>
				<ol class="roh-doc__updates">
					<?php foreach ( $roh_eps as $roh_ep ) : ?>
						<li>
							<span class="roh-doc__u-no"><?php echo esc_html( sprintf( 'EP %03d', $roh_ep['episode_number'] ) ); ?></span>
							<a class="roh-doc__u-t" href="<?php echo esc_url( $roh_ep['url'] ); ?>"><?php echo esc_html( preg_replace( '/^.*?:\s*/', '', $roh_ep['title'] ) ); ?></a>
							<?php echo roh_theme_badge( $roh_status_labels[ $roh_ep['production_status'] ] ?? ucfirst( str_replace( '_', ' ', $roh_ep['production_status'] ) ), 'production' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</li>
					<?php endforeach; ?>
				</ol>
			<?php endif; ?>
			<?php
			$roh_updates = post_type_exists( 'roh_prod_update' ) ? get_posts( array( 'post_type' => 'roh_prod_update', 'post_status' => 'publish', 'numberposts' => 3 ) ) : array();
			?>
			<?php if ( $roh_updates ) : ?>
				<h4 class="roh-doc__side-sub"><?php esc_html_e( 'Latest field notes', 'roh-heritage' ); ?></h4>
				<ul class="roh-doc__notes">
					<?php foreach ( $roh_updates as $roh_u ) : ?>
						<li><time datetime="<?php echo esc_attr( get_the_date( 'c', $roh_u ) ); ?>"><?php echo esc_html( get_the_date( '', $roh_u ) ); ?></time> <a href="<?php echo esc_url( get_permalink( $roh_u ) ); ?>"><?php echo esc_html( get_the_title( $roh_u ) ); ?></a></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
			<div class="roh-doc__yt" id="youtube-channel">
				<?php if ( '' !== $roh_youtube ) : ?>
					<a class="roh-btn roh-btn--primary" href="<?php echo esc_url( $roh_youtube ); ?>" rel="noopener" target="_blank"><?php esc_html_e( 'Subscribe on YouTube', 'roh-heritage' ); ?><span class="screen-reader-text"> <?php esc_html_e( '(opens in a new tab)', 'roh-heritage' ); ?></span></a>
				<?php else : ?>
					<p class="roh-doc__yt-pending"><?php esc_html_e( 'YouTube channel link pending — it will appear here once the channel is live.', 'roh-heritage' ); ?></p>
				<?php endif; ?>
			</div>
		</aside>
	</div>
</section>
