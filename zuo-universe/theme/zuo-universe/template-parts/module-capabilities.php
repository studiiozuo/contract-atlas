<?php
/**
 * Capability matrix: scores (optional) with linked evidence.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_s      = zuo_settings();
$zuo_skills = zuo_items( 'zuo_skill' );
$zuo_groups = zuo_choices( 'skill_group' );
$zuo_show   = ! empty( $zuo_s['show_scores'] );
?>
<section id="capabilities" class="zuo-section zuo-wrap" aria-labelledby="zuo-cap-title">
	<?php zuo_heading( __( 'Capability matrix', 'zuo-universe' ), $zuo_show ? __( 'Provisional assessment', 'zuo-universe' ) : __( 'Evidence-based capabilities', 'zuo-universe' ), 'h2', 'zuo-cap-title' ); ?>
	<?php if ( $zuo_show ) : ?>
		<p class="zuo-disclosure" role="note"><strong><?php esc_html_e( 'Provisional.', 'zuo-universe' ); ?></strong> <?php echo esc_html( $zuo_s['scores_note'] ); ?></p>
		<p class="zuo-overall"><span class="zuo-overall__n"><?php echo esc_html( (string) (int) $zuo_s['overall_score'] ); ?></span><span class="zuo-overall__label"><?php esc_html_e( 'Overall AI animation assessment (out of 100, provisional)', 'zuo-universe' ); ?></span></p>
	<?php endif; ?>
	<?php zuo_island_open( 'radar', array(), 'zuo-radar' ); ?><?php zuo_island_close(); ?>
	<div class="zuo-table-wrap">
		<table class="zuo-table zuo-skills">
			<caption class="screen-reader-text"><?php esc_html_e( 'Capabilities and the evidence for each', 'zuo-universe' ); ?></caption>
			<thead><tr>
				<th scope="col"><?php esc_html_e( 'Capability', 'zuo-universe' ); ?></th>
				<th scope="col"><?php esc_html_e( 'Category', 'zuo-universe' ); ?></th>
				<?php if ( $zuo_show ) : ?><th scope="col"><?php esc_html_e( 'Score', 'zuo-universe' ); ?></th><?php endif; ?>
				<th scope="col"><?php esc_html_e( 'Evidence', 'zuo-universe' ); ?></th>
			</tr></thead>
			<tbody>
			<?php foreach ( $zuo_skills as $zuo_sk ) : ?>
				<?php
				$zuo_score = (int) zuo_field( $zuo_sk->ID, 'score' );
				$zuo_link  = (string) zuo_field( $zuo_sk->ID, 'evidence_link' );
				if ( $zuo_link && str_starts_with( $zuo_link, '/' ) ) {
					$zuo_link = home_url( $zuo_link );
				}
				?>
				<tr>
					<th scope="row"><?php echo esc_html( get_the_title( $zuo_sk ) ); ?></th>
					<td><?php echo esc_html( $zuo_groups[ (string) zuo_field( $zuo_sk->ID, 'group' ) ] ?? '' ); ?></td>
					<?php if ( $zuo_show ) : ?>
						<td><span class="zuo-meter" style="--v:<?php echo esc_attr( (string) $zuo_score ); ?>"><span class="zuo-meter__n"><?php echo esc_html( (string) $zuo_score ); ?></span></span></td>
					<?php endif; ?>
					<td><?php echo esc_html( (string) zuo_field( $zuo_sk->ID, 'evidence' ) ); ?>
						<?php if ( $zuo_link ) : ?> <a class="zuo-link" href="<?php echo esc_url( $zuo_link ); ?>"><?php esc_html_e( 'See evidence', 'zuo-universe' ); ?><span class="screen-reader-text"> — <?php echo esc_html( get_the_title( $zuo_sk ) ); ?></span></a><?php endif; ?>
					</td>
				</tr>
			<?php endforeach; ?>
			</tbody>
		</table>
	</div>
</section>
