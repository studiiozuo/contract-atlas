<?php
/**
 * Single view for posts and every public Zuo content type (individual,
 * indexable case-study pages).
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
get_header();
while ( have_posts() ) :
	the_post();
	$zuo_post   = get_post();
	$zuo_type   = get_post_type_object( $zuo_post->post_type );
	$zuo_fields = zuo_fields_for( $zuo_post->post_type );
	$zuo_skip   = array( 'status', 'needs_material', 'order', 'environment', 'kind', 'series_id', 'case_study_id', 'video_url', 'captions_url', 'poster', 'reference_image', 'generated_image', 'final_image', 'code_sample', 'tower_height', 'tower_color', 'model', 'model_url', 'model_color', 'connects_to', 'preview_url', 'reality', 'category', 'episode_number', 'duration', 'external_url', 'repo_url', 'url', 'shop_url', 'verified' );
	$zuo_show   = array();
	foreach ( $zuo_fields as $zuo_k => $zuo_f ) {
		if ( ! in_array( $zuo_k, $zuo_skip, true ) && in_array( $zuo_f['type'], array( 'text', 'textarea' ), true ) ) {
			$zuo_show[ $zuo_k ] = preg_replace( '/\s*\(.*\)$/', '', $zuo_f['label'] );
		}
	}
	$zuo_status = isset( $zuo_fields['status'] ) ? (string) zuo_field( $zuo_post->ID, 'status' ) : '';
	$zuo_video  = isset( $zuo_fields['video_url'] ) ? (string) zuo_field( $zuo_post->ID, 'video_url' ) : '';
	?>
	<main id="main" class="zuo-main zuo-single">
		<article <?php post_class( 'zuo-wrap zuo-article' ); ?>>
			<header class="zuo-article__head">
				<nav class="zuo-crumbs" aria-label="<?php esc_attr_e( 'Breadcrumb', 'zuo-universe' ); ?>">
					<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php esc_html_e( 'Home', 'zuo-universe' ); ?></a>
					<?php if ( $zuo_type && $zuo_type->has_archive ) : ?>
						<span aria-hidden="true">/</span><a href="<?php echo esc_url( (string) get_post_type_archive_link( $zuo_post->post_type ) ); ?>"><?php echo esc_html( $zuo_type->labels->name ); ?></a>
					<?php endif; ?>
				</nav>
				<p class="zuo-kicker"><?php echo esc_html( $zuo_type ? $zuo_type->labels->singular_name : '' ); ?></p>
				<h1 class="zuo-display zuo-display--m"><?php the_title(); ?></h1>
				<?php echo $zuo_status ? zuo_status_badge( $zuo_status ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput ?>
				<?php if ( 'zuo_agent' === $zuo_post->post_type ) : ?>
					<?php echo zuo_reality_badge( (string) zuo_field( $zuo_post->ID, 'reality' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
				<?php endif; ?>
				<?php if ( has_excerpt() ) : ?><p class="zuo-lede"><?php echo esc_html( get_the_excerpt() ); ?></p><?php endif; ?>
			</header>

			<?php echo zuo_material_notice( $zuo_post->ID ); // phpcs:ignore WordPress.Security.EscapeOutput ?>

			<?php if ( $zuo_video ) : ?>
				<?php
				$zuo_poster = zuo_image( (int) zuo_field( $zuo_post->ID, 'poster' ) );
				$zuo_caps   = (string) zuo_field( $zuo_post->ID, 'captions_url' );
				zuo_island_open( 'player', array( 'single' => array( 'title' => get_the_title(), 'src' => $zuo_video, 'captions' => $zuo_caps, 'poster' => $zuo_poster['url'] ?? '' ) ), 'zuo-player' );
				?>
				<video controls preload="metadata" playsinline <?php echo $zuo_poster ? 'poster="' . esc_url( $zuo_poster['url'] ) . '"' : ''; ?>>
					<source src="<?php echo esc_url( $zuo_video ); ?>">
					<?php if ( $zuo_caps ) : ?><track kind="captions" srclang="en" label="English" src="<?php echo esc_url( $zuo_caps ); ?>" default><?php endif; ?>
				</video>
				<?php zuo_island_close(); ?>
			<?php elseif ( has_post_thumbnail() ) : ?>
				<figure class="zuo-article__media"><?php the_post_thumbnail( 'zuo-wide' ); ?></figure>
			<?php endif; ?>

			<div class="zuo-article__grid">
				<div class="zuo-prose"><?php the_content(); ?></div>
				<aside class="zuo-article__facts" aria-label="<?php esc_attr_e( 'Details', 'zuo-universe' ); ?>">
					<?php zuo_print_fields( $zuo_post->ID, $zuo_show ); ?>
					<?php
					foreach ( array( 'external_url' => __( 'Live site', 'zuo-universe' ), 'url' => __( 'Website', 'zuo-universe' ), 'repo_url' => __( 'Repository', 'zuo-universe' ), 'shop_url' => __( 'Shop', 'zuo-universe' ) ) as $zuo_k => $zuo_l ) {
						$zuo_u = isset( $zuo_fields[ $zuo_k ] ) ? (string) zuo_field( $zuo_post->ID, $zuo_k ) : '';
						if ( $zuo_u ) {
							printf( '<p><a class="zuo-link" href="%1$s" rel="noopener">%2$s ↗</a></p>', esc_url( $zuo_u ), esc_html( $zuo_l ) );
						}
					}
					$zuo_terms = get_the_term_list( $zuo_post->ID, 'zuo_tech', '<p class="zuo-tags">', ' ', '</p>' );
					if ( $zuo_terms && ! is_wp_error( $zuo_terms ) ) {
						echo wp_kses_post( $zuo_terms );
					}
					?>
				</aside>
			</div>

			<?php $zuo_code = isset( $zuo_fields['code_sample'] ) ? (string) zuo_field( $zuo_post->ID, 'code_sample' ) : ''; ?>
			<?php if ( $zuo_code ) : ?>
				<section class="zuo-section" aria-labelledby="zuo-code-title">
					<h2 id="zuo-code-title" class="zuo-kicker"><?php esc_html_e( 'Sanitised code sample', 'zuo-universe' ); ?></h2>
					<pre class="zuo-code" tabindex="0"><code><?php echo esc_html( $zuo_code ); ?></code></pre>
				</section>
			<?php endif; ?>

			<?php if ( 'zuo_series' === $zuo_post->post_type ) : ?>
				<?php
				$zuo_eps = array_filter( zuo_items( 'zuo_episode' ), static fn( $e ) => (int) zuo_field( $e->ID, 'series_id' ) === $zuo_post->ID );
				usort( $zuo_eps, static fn( $a, $b ) => (int) zuo_field( $a->ID, 'episode_number' ) <=> (int) zuo_field( $b->ID, 'episode_number' ) );
				?>
				<section class="zuo-section" aria-labelledby="zuo-eps-title">
					<h2 id="zuo-eps-title" class="zuo-title"><?php esc_html_e( 'Episodes', 'zuo-universe' ); ?></h2>
					<?php if ( $zuo_eps ) : ?>
						<ol class="zuo-episodes"><?php foreach ( $zuo_eps as $zuo_e ) : ?><li><a href="<?php echo esc_url( get_permalink( $zuo_e ) ); ?>"><?php echo esc_html( get_the_title( $zuo_e ) ); ?></a> <?php echo zuo_status_badge( (string) zuo_field( $zuo_e->ID, 'status' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?></li><?php endforeach; ?></ol>
					<?php else : ?>
						<p class="zuo-muted"><?php esc_html_e( 'No episodes published yet.', 'zuo-universe' ); ?></p>
					<?php endif; ?>
				</section>
			<?php endif; ?>

			<?php if ( 'zuo_case_study' === $zuo_post->post_type ) : ?>
				<?php
				$zuo_cmp = array(
					'title'     => get_the_title(),
					'reference' => zuo_image( (int) zuo_field( $zuo_post->ID, 'reference_image' ) ),
					'generated' => zuo_image( (int) zuo_field( $zuo_post->ID, 'generated_image' ) ),
					'final'     => zuo_image( (int) zuo_field( $zuo_post->ID, 'final_image' ) ),
				);
				?>
				<?php if ( $zuo_cmp['reference'] && $zuo_cmp['final'] ) : ?>
					<section class="zuo-section" aria-labelledby="zuo-cmp-title">
						<h2 id="zuo-cmp-title" class="zuo-title"><?php esc_html_e( 'Before and after', 'zuo-universe' ); ?></h2>
						<?php zuo_island_open( 'compare', array( 'items' => array( $zuo_cmp ) ), 'zuo-compare' ); ?>
						<div class="zuo-grid zuo-grid--3">
							<?php foreach ( array( 'reference', 'generated', 'final' ) as $zuo_k ) : ?>
								<?php if ( $zuo_cmp[ $zuo_k ] ) : ?><img src="<?php echo esc_url( $zuo_cmp[ $zuo_k ]['url'] ); ?>" alt="<?php echo esc_attr( $zuo_cmp[ $zuo_k ]['alt'] ?: $zuo_k ); ?>" loading="lazy"><?php endif; ?>
							<?php endforeach; ?>
						</div>
						<?php zuo_island_close(); ?>
					</section>
				<?php endif; ?>
			<?php endif; ?>
		</article>
	</main>
	<?php
endwhile;
get_footer();
