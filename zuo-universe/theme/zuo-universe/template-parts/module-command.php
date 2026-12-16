<?php
/**
 * AI command center — sandbox simulation. The island runs entirely in the
 * browser on sample data; it makes no network calls.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
?>
<section id="command" class="zuo-section zuo-wrap" aria-labelledby="zuo-cmd-title">
	<?php zuo_heading( __( 'Sandbox mode · Sample data', 'zuo-universe' ), __( 'Production command center', 'zuo-universe' ), 'h2', 'zuo-cmd-title' ); ?>
	<p class="zuo-disclosure" role="note"><strong><?php esc_html_e( 'Simulation.', 'zuo-universe' ); ?></strong> <?php esc_html_e( 'This demonstration runs in your browser with sample data. It triggers no paid API calls, no external actions, and is separate from any real business operations.', 'zuo-universe' ); ?></p>
	<?php zuo_island_open( 'command', array(), 'zuo-command' ); ?>
	<div class="zuo-panel">
		<p><?php esc_html_e( 'With JavaScript enabled you can start a simulated 90-second episode production and watch research, creative, generation, editing, sound and QA agents move it through each stage, with task dependencies, a live cost meter and QA gates.', 'zuo-universe' ); ?></p>
		<ol class="zuo-inline-list">
			<li><?php esc_html_e( 'Brief intake', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'Script', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'References', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'Storyboard', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'Generation', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'Assembly', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'Sound', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'QA', 'zuo-universe' ); ?></li><li><?php esc_html_e( 'Delivery', 'zuo-universe' ); ?></li>
		</ol>
	</div>
	<?php zuo_island_close(); ?>
</section>
