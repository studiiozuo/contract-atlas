<?php
/**
 * Environment page (one URL per environment).
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
get_header();
$zuo_key  = zuo_current_environment();
$zuo_envs = zuo_enabled_environments();
$zuo_env  = $zuo_envs[ $zuo_key ];
$zuo_keys = array_keys( array_filter( $zuo_envs, static fn( $e ) => 'resume' !== $e['key'] ) );
$zuo_pos  = array_search( $zuo_key, $zuo_keys, true );
?>
<main id="main" class="zuo-main zuo-envpage">
	<section class="zuo-envhero" aria-labelledby="zuo-env-title">
		<?php if ( 'resume' !== $zuo_key ) : ?>
			<?php zuo_island_open( 'env-scene', array( 'env' => $zuo_key ), 'zuo-envhero__scene' ); ?><?php zuo_island_close(); ?>
		<?php endif; ?>
		<div class="zuo-wrap zuo-envhero__content">
			<nav class="zuo-crumbs" aria-label="<?php esc_attr_e( 'Breadcrumb', 'zuo-universe' ); ?>">
				<a href="<?php echo esc_url( home_url( '/#nexus' ) ); ?>"><?php esc_html_e( 'The Nexus', 'zuo-universe' ); ?></a>
				<span aria-hidden="true">/</span>
				<span aria-current="page"><?php echo esc_html( $zuo_env['index'] ); ?></span>
			</nav>
			<p class="zuo-kicker"><?php echo esc_html( $zuo_env['kicker'] ); ?></p>
			<h1 id="zuo-env-title" class="zuo-display"><?php echo esc_html( $zuo_env['title'] ); ?></h1>
			<p class="zuo-lede"><?php echo esc_html( $zuo_env['summary'] ); ?></p>
		</div>
	</section>

	<?php zuo_part( 'environment-' . $zuo_key, array( 'env' => $zuo_env ) ); ?>

	<?php if ( false !== $zuo_pos && count( $zuo_keys ) > 1 ) : ?>
		<?php
		$zuo_prev = $zuo_envs[ $zuo_keys[ ( $zuo_pos - 1 + count( $zuo_keys ) ) % count( $zuo_keys ) ] ];
		$zuo_next = $zuo_envs[ $zuo_keys[ ( $zuo_pos + 1 ) % count( $zuo_keys ) ] ];
		?>
		<nav class="zuo-wrap zuo-envnav" aria-label="<?php esc_attr_e( 'Environments', 'zuo-universe' ); ?>">
			<a href="<?php echo esc_url( $zuo_prev['url'] ); ?>" rel="prev"><span class="zuo-kicker">← <?php esc_html_e( 'Previous', 'zuo-universe' ); ?></span><?php echo esc_html( $zuo_prev['title'] ); ?></a>
			<a href="<?php echo esc_url( $zuo_next['url'] ); ?>" rel="next"><span class="zuo-kicker"><?php esc_html_e( 'Next', 'zuo-universe' ); ?> →</span><?php echo esc_html( $zuo_next['title'] ); ?></a>
		</nav>
	<?php endif; ?>
</main>
<?php
get_footer();
