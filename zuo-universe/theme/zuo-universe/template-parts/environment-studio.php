<?php
/**
 * The Animation Studio.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_series   = zuo_items( 'zuo_series' );
$zuo_episodes = zuo_items( 'zuo_episode' );
$zuo_cases    = array_filter( zuo_items( 'zuo_case_study' ), static fn( $c ) => in_array( zuo_field( $c->ID, 'kind' ), array( 'studio', '' ), true ) );
$zuo_compare  = array_values(
	array_filter(
		array_map(
			static fn( $c ) => array(
				'title'     => get_the_title( $c ),
				'reference' => zuo_image( (int) zuo_field( $c->ID, 'reference_image' ) ),
				'generated' => zuo_image( (int) zuo_field( $c->ID, 'generated_image' ) ),
				'final'     => zuo_image( (int) zuo_field( $c->ID, 'final_image' ) ),
			),
			$zuo_cases
		),
		static fn( $c ) => $c['reference'] && $c['final']
	)
);
?>
<section id="series" class="zuo-section zuo-wrap" aria-labelledby="zuo-series-title">
	<?php zuo_heading( __( 'Bathtub CEOs', 'zuo-universe' ), __( 'Portfolio collections', 'zuo-universe' ), 'h2', 'zuo-series-title' ); ?>
	<ul class="zuo-legend">
		<?php foreach ( array( 'completed', 'in-progress', 'concept', 'pending' ) as $zuo_st ) : ?>
			<li><?php echo zuo_status_badge( $zuo_st ); // phpcs:ignore WordPress.Security.EscapeOutput ?></li>
		<?php endforeach; ?>
	</ul>
	<div class="zuo-grid zuo-grid--3">
		<?php foreach ( $zuo_series as $zuo_s ) : ?>
			<?php zuo_card( $zuo_s, array( 'kicker' => (string) zuo_field( $zuo_s->ID, 'genre' ) ?: __( 'Series', 'zuo-universe' ) ) ); ?>
		<?php endforeach; ?>
	</div>
</section>

<section id="screening-room" class="zuo-section zuo-wrap" aria-labelledby="zuo-player-title">
	<?php zuo_heading( __( 'Screening room', 'zuo-universe' ), __( 'Episodes', 'zuo-universe' ), 'h2', 'zuo-player-title' ); ?>
	<?php
	$zuo_playable = array_values( array_filter( $zuo_episodes, static fn( $e ) => (string) zuo_field( $e->ID, 'video_url' ) ) );
	if ( $zuo_playable ) :
		$zuo_first = $zuo_playable[0];
		$zuo_poster = zuo_image( (int) zuo_field( $zuo_first->ID, 'poster' ) );
		?>
		<?php zuo_island_open( 'player', array(), 'zuo-player' ); ?>
		<figure class="zuo-player__fallback">
			<video controls preload="metadata" playsinline <?php echo $zuo_poster ? 'poster="' . esc_url( $zuo_poster['url'] ) . '"' : ''; ?>>
				<source src="<?php echo esc_url( (string) zuo_field( $zuo_first->ID, 'video_url' ) ); ?>">
				<?php if ( zuo_field( $zuo_first->ID, 'captions_url' ) ) : ?>
					<track kind="captions" srclang="en" label="English" src="<?php echo esc_url( (string) zuo_field( $zuo_first->ID, 'captions_url' ) ); ?>" default>
				<?php endif; ?>
			</video>
			<figcaption><?php echo esc_html( get_the_title( $zuo_first ) ); ?></figcaption>
		</figure>
		<ol class="zuo-episodes">
			<?php foreach ( $zuo_playable as $zuo_e ) : ?>
				<li><a href="<?php echo esc_url( get_permalink( $zuo_e ) ); ?>"><?php echo esc_html( get_the_title( $zuo_e ) ); ?></a></li>
			<?php endforeach; ?>
		</ol>
		<?php zuo_island_close(); ?>
	<?php else : ?>
		<div class="zuo-panel zuo-empty">
			<p><?php esc_html_e( 'Episodes will screen here once the founder uploads finished work. Only completed, real productions are shown — no placeholder animation is presented as client work.', 'zuo-universe' ); ?></p>
			<?php if ( current_user_can( 'edit_posts' ) ) : ?>
				<p><a class="zuo-btn zuo-btn--small" href="<?php echo esc_url( admin_url( 'post-new.php?post_type=zuo_episode' ) ); ?>"><?php esc_html_e( 'Upload an episode', 'zuo-universe' ); ?></a></p>
			<?php endif; ?>
		</div>
	<?php endif; ?>
</section>

<?php zuo_render_module( 'pipeline' ); ?>

<section id="case-studies" class="zuo-section zuo-wrap" aria-labelledby="zuo-cases-title">
	<?php zuo_heading( __( 'How it was made', 'zuo-universe' ), __( 'Case studies', 'zuo-universe' ), 'h2', 'zuo-cases-title' ); ?>
	<div class="zuo-grid zuo-grid--2">
		<?php foreach ( $zuo_cases as $zuo_c ) : ?>
			<?php zuo_card( $zuo_c, array( 'kicker' => __( 'Case study', 'zuo-universe' ) ) ); ?>
		<?php endforeach; ?>
	</div>
</section>

<section id="before-after" class="zuo-section zuo-wrap" aria-labelledby="zuo-ba-title">
	<?php zuo_heading( __( 'Reference → generated → final', 'zuo-universe' ), __( 'Before and after', 'zuo-universe' ), 'h2', 'zuo-ba-title' ); ?>
	<?php if ( $zuo_compare ) : ?>
		<?php zuo_island_open( 'compare', array( 'items' => $zuo_compare ), 'zuo-compare' ); ?>
		<?php foreach ( $zuo_compare as $zuo_c ) : ?>
			<figure class="zuo-compare__static">
				<div class="zuo-grid zuo-grid--3">
					<?php foreach ( array( 'reference', 'generated', 'final' ) as $zuo_k ) : ?>
						<?php if ( $zuo_c[ $zuo_k ] ) : ?>
							<img src="<?php echo esc_url( $zuo_c[ $zuo_k ]['url'] ); ?>" alt="<?php echo esc_attr( $zuo_c[ $zuo_k ]['alt'] ?: $zuo_c['title'] . ' — ' . $zuo_k ); ?>" loading="lazy" width="<?php echo esc_attr( (string) $zuo_c[ $zuo_k ]['width'] ); ?>" height="<?php echo esc_attr( (string) $zuo_c[ $zuo_k ]['height'] ); ?>">
						<?php endif; ?>
					<?php endforeach; ?>
				</div>
				<figcaption><?php echo esc_html( $zuo_c['title'] ); ?></figcaption>
			</figure>
		<?php endforeach; ?>
		<?php zuo_island_close(); ?>
	<?php else : ?>
		<div class="zuo-panel zuo-empty"><p><?php esc_html_e( 'The interactive comparison appears when a case study has a reference image and a completed scene attached.', 'zuo-universe' ); ?></p></div>
	<?php endif; ?>
</section>

<?php zuo_render_module( 'economics' ); ?>
