<?php
/**
 * Agent network: 3D graph + accessible grouped list.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_agents = zuo_items( 'zuo_agent' );
$zuo_cats   = zuo_choices( 'agent_category' );
$zuo_by     = array();
foreach ( $zuo_agents as $zuo_a ) {
	$zuo_by[ (string) zuo_field( $zuo_a->ID, 'category' ) ][] = $zuo_a;
}
?>
<section id="agents" class="zuo-section" aria-labelledby="zuo-agents-title">
	<div class="zuo-wrap">
		<?php zuo_heading( __( 'Agent architecture', 'zuo-universe' ), __( 'The network', 'zuo-universe' ), 'h2', 'zuo-agents-title' ); ?>
		<p class="zuo-muted"><?php esc_html_e( 'Each node is an agent or a connected service. Select one to see its purpose, inputs, outputs and integrations.', 'zuo-universe' ); ?></p>
		<ul class="zuo-legend" aria-label="<?php esc_attr_e( 'Labels', 'zuo-universe' ); ?>">
			<?php foreach ( zuo_choices( 'reality' ) as $zuo_k => $zuo_l ) : ?>
				<li><?php echo zuo_reality_badge( $zuo_k ); // phpcs:ignore WordPress.Security.EscapeOutput ?></li>
			<?php endforeach; ?>
		</ul>
	</div>
	<?php zuo_island_open( 'agents', array(), 'zuo-agents__stage' ); ?><?php zuo_island_close(); ?>
	<div class="zuo-wrap zuo-agents__list">
		<?php foreach ( $zuo_cats as $zuo_cat => $zuo_label ) : ?>
			<?php if ( empty( $zuo_by[ $zuo_cat ] ) ) { continue; } ?>
			<section class="zuo-agents__group" aria-labelledby="zuo-agents-<?php echo esc_attr( $zuo_cat ); ?>">
				<h3 id="zuo-agents-<?php echo esc_attr( $zuo_cat ); ?>" class="zuo-kicker"><?php echo esc_html( $zuo_label ); ?></h3>
				<?php foreach ( $zuo_by[ $zuo_cat ] as $zuo_a ) : ?>
					<details class="zuo-agent" id="agent-<?php echo esc_attr( $zuo_a->post_name ); ?>">
						<summary><span class="zuo-agent__name"><?php echo esc_html( get_the_title( $zuo_a ) ); ?></span> <?php echo zuo_reality_badge( (string) zuo_field( $zuo_a->ID, 'reality' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?></summary>
						<?php
						zuo_print_fields(
							$zuo_a->ID,
							array(
								'system'       => __( 'System', 'zuo-universe' ),
								'purpose'      => __( 'Purpose', 'zuo-universe' ),
								'inputs'       => __( 'Inputs', 'zuo-universe' ),
								'outputs'      => __( 'Outputs', 'zuo-universe' ),
								'integrations' => __( 'Integrations', 'zuo-universe' ),
							)
						);
						$zuo_case = (int) zuo_field( $zuo_a->ID, 'case_study_id' );
						if ( $zuo_case && 'publish' === get_post_status( $zuo_case ) ) {
							printf( '<p><a class="zuo-link" href="%1$s">%2$s →</a></p>', esc_url( get_permalink( $zuo_case ) ), esc_html( get_the_title( $zuo_case ) ) );
						}
						?>
					</details>
				<?php endforeach; ?>
			</section>
		<?php endforeach; ?>
	</div>
</section>
