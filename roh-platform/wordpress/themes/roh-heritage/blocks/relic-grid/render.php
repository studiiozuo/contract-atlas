<?php
/**
 * Relic archive index (?view=artisans|encyclopedia|provenance, default authentic products).
 *
 * @package roh-heritage
 */

defined( 'ABSPATH' ) || exit;

$roh_view = (string) ( $attributes['view'] ?? '' );
if ( '' === $roh_view ) {
	$roh_view = isset( $_GET['view'] ) ? sanitize_key( wp_unslash( $_GET['view'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
}
if ( ! in_array( $roh_view, array( 'artisans', 'encyclopedia', 'provenance' ), true ) ) {
	$roh_view = '';
}
$roh_tabs = array(
	''             => __( 'Authentic products', 'roh-heritage' ),
	'artisans'     => __( 'Artisan profiles', 'roh-heritage' ),
	'encyclopedia' => __( 'Cultural encyclopedia', 'roh-heritage' ),
	'provenance'   => __( 'Provenance records', 'roh-heritage' ),
);
$roh_relics = roh_theme_relics();
$roh_status_labels = array(
	'not_sourced'        => __( 'Not sourced', 'roh-heritage' ),
	'in_review'          => __( 'In review', 'roh-heritage' ),
	'documents_received' => __( 'Documents received — under review', 'roh-heritage' ),
	'verified'           => __( 'Verified', 'roh-heritage' ),
	'rejected'           => __( 'Rejected', 'roh-heritage' ),
);
?>
<div <?php echo roh_theme_wrapper_attrs( array( 'class' => 'roh-index' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<nav class="roh-tabs" aria-label="<?php esc_attr_e( 'Relic archive sections', 'roh-heritage' ); ?>">
		<ul>
			<?php foreach ( $roh_tabs as $roh_key => $roh_label ) : ?>
				<li><a class="roh-tabs__link" href="<?php echo esc_url( roh_theme_url( 'relics', (string) $roh_key ) ); ?>"<?php echo $roh_key === $roh_view ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $roh_label ); ?></a></li>
			<?php endforeach; ?>
		</ul>
	</nav>

	<?php if ( 'artisans' === $roh_view ) : ?>
		<?php $roh_artisans = array_filter( $roh_relics, static fn( $r ) => ! empty( $r['artisan'] ) && roh_theme_relic_verified( $r ) ); ?>
		<?php if ( empty( $roh_artisans ) ) : ?>
			<p class="roh-empty"><?php esc_html_e( 'No artisan profiles yet. Makers are profiled only after they have given informed consent — no artisan has been contacted or confirmed so far.', 'roh-heritage' ); ?></p>
		<?php else : ?>
			<ul class="roh-relics__grid">
				<?php foreach ( $roh_artisans as $roh_r ) : ?>
					<li class="roh-relic-card"><h2 class="roh-relic-card__title"><?php echo esc_html( is_array( $roh_r['artisan'] ) ? (string) ( $roh_r['artisan']['name'] ?? '' ) : (string) $roh_r['artisan'] ); ?></h2><p><?php echo esc_html( $roh_r['name'] ); ?></p></li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>

	<?php elseif ( 'encyclopedia' === $roh_view ) : ?>
		<div class="roh-encyclopedia">
			<?php foreach ( roh_theme_expeditions() as $roh_e ) : ?>
				<article class="roh-entry" aria-labelledby="roh-entry-<?php echo esc_attr( $roh_e['id'] ); ?>">
					<p class="roh-eyebrow"><?php echo esc_html( $roh_e['country'] . ' · ' . $roh_e['craft_category'] ); ?></p>
					<h2 id="roh-entry-<?php echo esc_attr( $roh_e['id'] ); ?>" class="roh-entry__title"><?php echo esc_html( $roh_e['title'] ); ?></h2>
					<?php echo roh_theme_provisional_label(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<p><?php echo esc_html( $roh_e['heritage_overview'] ); ?></p>
					<p><a href="<?php echo esc_url( $roh_e['url'] ); ?>"><?php esc_html_e( 'Expedition file', 'roh-heritage' ); ?></a></p>
				</article>
			<?php endforeach; ?>
		</div>

	<?php elseif ( 'provenance' === $roh_view ) : ?>
		<div class="roh-table-wrap">
			<table class="roh-table">
				<caption><?php esc_html_e( 'Provenance register — every planned relic, its sourcing state and documentation on file.', 'roh-heritage' ); ?></caption>
				<thead><tr><th scope="col"><?php esc_html_e( 'Relic', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Expedition', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Provenance', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Artisan (with consent)', 'roh-heritage' ); ?></th><th scope="col"><?php esc_html_e( 'Provenance record', 'roh-heritage' ); ?></th></tr></thead>
				<tbody>
					<?php foreach ( $roh_relics as $roh_r ) : ?>
						<tr>
							<th scope="row"><a href="<?php echo esc_url( $roh_r['url'] ); ?>"><?php echo esc_html( $roh_r['name'] ); ?></a></th>
							<td><?php echo esc_html( $roh_r['expedition_id'] ); ?></td>
							<td><?php echo esc_html( $roh_status_labels[ $roh_r['provenance_status'] ] ?? $roh_r['provenance_status'] ); ?></td>
							<td><?php echo ! empty( $roh_r['artisan'] ) ? esc_html__( 'On file', 'roh-heritage' ) : esc_html__( 'None on file', 'roh-heritage' ); ?></td>
							<td><?php echo roh_theme_relic_verified( $roh_r ) ? esc_html__( 'Verified record', 'roh-heritage' ) : esc_html__( 'None published', 'roh-heritage' ); ?></td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
		</div>

	<?php else : ?>
		<?php foreach ( roh_theme_expeditions() as $roh_e ) : ?>
			<?php $roh_group = array_filter( $roh_relics, static fn( $r ) => $r['expedition_id'] === $roh_e['id'] ); ?>
			<?php if ( empty( $roh_group ) ) { continue; } ?>
			<section class="roh-relic-group" aria-labelledby="roh-rg-<?php echo esc_attr( $roh_e['id'] ); ?>" style="<?php echo esc_attr( roh_theme_palette_style( $roh_e['palette'] ) ); ?>">
				<h2 id="roh-rg-<?php echo esc_attr( $roh_e['id'] ); ?>" class="roh-relic-group__title"><span><?php echo esc_html( $roh_e['number'] ); ?></span> <?php echo esc_html( $roh_e['title'] ); ?></h2>
				<ul class="roh-relics__grid">
					<?php foreach ( $roh_group as $roh_r ) : ?>
						<li class="roh-relic-card">
							<h3 class="roh-relic-card__title"><a href="<?php echo esc_url( $roh_r['url'] ); ?>"><?php echo esc_html( $roh_r['name'] ); ?></a></h3>
							<?php echo roh_theme_relic_verified( $roh_r ) ? roh_theme_badge( __( 'Provenance verified', 'roh-heritage' ), 'verified' ) : roh_theme_unsourced_label(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</li>
					<?php endforeach; ?>
				</ul>
			</section>
		<?php endforeach; ?>
	<?php endif; ?>
</div>
