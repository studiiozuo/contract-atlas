<?php
/**
 * Home: hero, opening cinematic, the Nexus and paths into every environment.
 *
 * All text is server-rendered; the intro overlay and WebGL are enhancements
 * and never block access to this content.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
get_header();
$zuo_s    = zuo_settings();
$zuo_envs = zuo_enabled_environments();
?>
<main id="main" class="zuo-main">
	<?php if ( $zuo_s['intro_enabled'] ) : ?>
		<?php zuo_island_open( 'intro', array(), 'zuo-intro-mount' ); ?><?php zuo_island_close(); ?>
	<?php endif; ?>

	<section class="zuo-hero" aria-labelledby="zuo-hero-title">
		<?php zuo_island_open( 'hero-scene', array(), 'zuo-hero__scene' ); ?><?php zuo_island_close(); ?>
		<div class="zuo-wrap zuo-hero__content">
			<p class="zuo-kicker zuo-hero__kicker"><?php echo esc_html( $zuo_s['title'] ); ?></p>
			<h1 id="zuo-hero-title" class="zuo-hero__title">
				<span class="zuo-hero__name"><?php echo esc_html( mb_strtoupper( $zuo_s['name'] ) ); ?></span>
				<span class="zuo-hero__tagline"><?php echo esc_html( mb_strtoupper( $zuo_s['tagline'] ) ); ?></span>
			</h1>
			<p class="zuo-hero__disciplines"><?php echo esc_html( $zuo_s['disciplines'] ); ?></p>
			<p class="zuo-hero__statement"><?php echo esc_html( $zuo_s['statement'] ); ?></p>
			<div class="zuo-hero__actions">
				<a class="zuo-btn" href="#nexus"><?php esc_html_e( 'Enter the Universe', 'zuo-universe' ); ?></a>
				<?php if ( isset( $zuo_envs['studio'] ) ) : ?>
					<a class="zuo-btn zuo-btn--ghost" href="<?php echo esc_url( $zuo_envs['studio']['url'] ); ?>"><?php esc_html_e( 'View My Work', 'zuo-universe' ); ?></a>
				<?php endif; ?>
			</div>
			<ul class="zuo-hero__titles" aria-label="<?php esc_attr_e( 'Disciplines', 'zuo-universe' ); ?>">
				<?php foreach ( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $zuo_s['secondary_titles'] ) ) ) as $zuo_t ) : ?>
					<li><?php echo esc_html( $zuo_t ); ?></li>
				<?php endforeach; ?>
			</ul>
		</div>
	</section>

	<?php zuo_render_module( 'nexus' ); ?>

	<section class="zuo-section zuo-wrap" aria-labelledby="zuo-proof">
		<?php zuo_heading( __( 'Demonstration over declaration', 'zuo-universe' ), __( 'This site is the first exhibit', 'zuo-universe' ), 'h2', 'zuo-proof' ); ?>
		<div class="zuo-grid zuo-grid--3">
			<div class="zuo-panel" data-reveal>
				<p class="zuo-panel__num">01</p>
				<h3><?php esc_html_e( 'Built, not templated', 'zuo-universe' ); ?></h3>
				<p><?php esc_html_e( 'A custom WordPress theme with real-time WebGL, GLSL shaders and a Python service layer — no page builder.', 'zuo-universe' ); ?></p>
			</div>
			<div class="zuo-panel" data-reveal>
				<p class="zuo-panel__num">02</p>
				<h3><?php esc_html_e( 'Working systems', 'zuo-universe' ); ?></h3>
				<p><?php esc_html_e( 'Agent architectures from software that runs today, labelled apart from simulated demonstrations.', 'zuo-universe' ); ?></p>
			</div>
			<div class="zuo-panel" data-reveal>
				<p class="zuo-panel__num">03</p>
				<h3><?php esc_html_e( 'Honest numbers', 'zuo-universe' ); ?></h3>
				<p><?php esc_html_e( 'Every figure says where it came from. Founder-reported means founder-reported.', 'zuo-universe' ); ?></p>
			</div>
		</div>
	</section>

	<?php if ( isset( $zuo_envs['ventures'] ) ) : ?>
		<section class="zuo-section zuo-wrap" aria-labelledby="zuo-ventures-teaser">
			<?php zuo_heading( __( 'The ecosystem', 'zuo-universe' ), __( 'Five ventures, one operating system', 'zuo-universe' ), 'h2', 'zuo-ventures-teaser' ); ?>
			<ul class="zuo-venture-strip">
				<?php foreach ( zuo_items( 'zuo_venture' ) as $zuo_v ) : ?>
					<li data-reveal>
						<a href="<?php echo esc_url( get_permalink( $zuo_v ) ); ?>">
							<span class="zuo-venture-strip__name"><?php echo esc_html( get_the_title( $zuo_v ) ); ?></span>
							<span class="zuo-venture-strip__sector"><?php echo esc_html( (string) zuo_field( $zuo_v->ID, 'tagline' ) ); ?></span>
						</a>
					</li>
				<?php endforeach; ?>
			</ul>
			<p><a class="zuo-link" href="<?php echo esc_url( $zuo_envs['ventures']['url'] ); ?>"><?php esc_html_e( 'Walk the Venture District', 'zuo-universe' ); ?> →</a></p>
		</section>
	<?php endif; ?>

	<?php if ( zuo_section_enabled( 'testimonials' ) ) : ?>
		<?php zuo_part( 'testimonials' ); ?>
	<?php endif; ?>

	<?php if ( isset( $zuo_envs['nextbuild'] ) ) : ?>
		<section class="zuo-section zuo-cta" aria-labelledby="zuo-cta-title">
			<div class="zuo-wrap">
				<p class="zuo-kicker"><?php esc_html_e( 'Hire · Commission · Build · Partner', 'zuo-universe' ); ?></p>
				<h2 id="zuo-cta-title" class="zuo-display"><?php esc_html_e( 'THE NEXT BUILD', 'zuo-universe' ); ?></h2>
				<a class="zuo-btn" href="<?php echo esc_url( $zuo_envs['nextbuild']['url'] ); ?>"><?php esc_html_e( 'Start a conversation', 'zuo-universe' ); ?></a>
			</div>
		</section>
	<?php endif; ?>
</main>
<?php
get_footer();
