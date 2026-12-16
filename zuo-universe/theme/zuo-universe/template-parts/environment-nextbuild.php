<?php
/**
 * THE NEXT BUILD — four inquiry pathways.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_paths = array(
	'hire'        => array( __( 'Hire Me', 'zuo-universe' ), __( 'Creative technology, AI production and systems leadership roles.', 'zuo-universe' ) ),
	'animation'   => array( __( 'Commission an Animation', 'zuo-universe' ), __( 'Episodes, series and branded animated content from Bathtub CEOs.', 'zuo-universe' ) ),
	'ai-system'   => array( __( 'Build an AI System', 'zuo-universe' ), __( 'Agent workflows, automation and immersive web builds through PixelSpun.', 'zuo-universe' ) ),
	'partnership' => array( __( 'Discuss a Partnership', 'zuo-universe' ), __( 'Investors, collaborators and ventures that fit the universe.', 'zuo-universe' ) ),
);
?>
<section class="zuo-section zuo-wrap" aria-labelledby="zuo-paths-title">
	<h2 id="zuo-paths-title" class="screen-reader-text"><?php esc_html_e( 'Inquiry pathways', 'zuo-universe' ); ?></h2>
	<ul class="zuo-grid zuo-grid--4 zuo-paths">
		<?php foreach ( $zuo_paths as $zuo_k => $zuo_p ) : ?>
			<li class="zuo-path" data-reveal>
				<a href="<?php echo esc_url( add_query_arg( 'path', $zuo_k, home_url( '/next-build/' ) ) . '#inquiry' ); ?>" data-path="<?php echo esc_attr( $zuo_k ); ?>">
					<span class="zuo-path__title"><?php echo esc_html( $zuo_p[0] ); ?></span>
					<span class="zuo-path__text"><?php echo esc_html( $zuo_p[1] ); ?></span>
				</a>
			</li>
		<?php endforeach; ?>
	</ul>
</section>
<section class="zuo-section zuo-wrap" aria-label="<?php esc_attr_e( 'Inquiry form', 'zuo-universe' ); ?>">
	<?php zuo_inquiry_form( 'hire', 'nextbuild' ); ?>
</section>
