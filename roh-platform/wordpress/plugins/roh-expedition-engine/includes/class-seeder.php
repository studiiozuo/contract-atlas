<?php
/**
 * Seeds expedition, episode and relic records + budget lines from data/seed/*.json.
 * Idempotent: existing records (matched by expedition id / slug) are not duplicated.
 * Seeded posts are created as DRAFTS so nothing is published without owner review.
 *
 * Demo ledger entries (optional, flagged is_demo=1) let the UI be reviewed before real sales.
 * Demo entries are ignored automatically as soon as one real ledger entry exists.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Seeder {

	public static function seed_dir(): string {
		if ( defined( 'ROH_SEED_DIR' ) ) {
			return trailingslashit( (string) ROH_SEED_DIR );
		}
		$bundled = ROH_ENGINE_DIR . 'seed/';
		if ( is_dir( $bundled ) ) {
			return $bundled;
		}
		return trailingslashit( dirname( ROH_ENGINE_DIR, 3 ) ) . 'data/seed/'; // Repository layout.
	}

	public static function seed_json( string $file ): array {
		$path = self::seed_dir() . $file;
		if ( ! is_readable( $path ) ) {
			return array();
		}
		$data = json_decode( (string) file_get_contents( $path ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		return is_array( $data ) ? $data : array();
	}

	public static function milestone_template(): array {
		$t = self::seed_json( 'expeditions.json' )['milestone_template'] ?? array();
		return $t ?: array(
			array( 'key' => 'archive', 'threshold' => 50000, 'label' => 'THE ARCHIVE OPENS', 'unlocks' => 'Cultural research articles and visual dossiers.' ),
			array( 'key' => 'artisans', 'threshold' => 150000, 'label' => 'THE ARTISANS', 'unlocks' => 'Artisan interviews and sourcing updates.' ),
			array( 'key' => 'production', 'threshold' => 300000, 'label' => 'THE PRODUCTION', 'unlocks' => 'Documentary pre-production updates.' ),
			array( 'key' => 'journey', 'threshold' => 600000, 'label' => 'THE JOURNEY', 'unlocks' => 'Expedition becomes eligible for booking review.' ),
			array( 'key' => 'field', 'threshold' => 850000, 'label' => 'THE FIELD', 'unlocks' => 'On-location or approved remote production budget.' ),
			array( 'key' => 'discovery', 'threshold' => 1000000, 'label' => 'THE DISCOVERY', 'unlocks' => 'Target documentary and initial product sourcing budget fully funded.' ),
		);
	}

	/** Read-only fixture expeditions used before seeding (UI labels these as demo data). */
	public static function expeditions_from_seed(): array {
		$json = self::seed_json( 'expeditions.json' );
		$out  = array();
		foreach ( $json['expeditions'] ?? array() as $e ) {
			$out[] = self::normalise( $e, $json );
		}
		return $out;
	}

	private static function normalise( array $e, array $json ): array {
		unset( $e['budget_lines'] );
		$e['currency']          = $json['currency'] ?? 'USD';
		$e['allocation_bp']     = $e['allocation_bp'] ?? null;
		$e['milestones']        = $e['milestones'] ?? ( $json['milestone_template'] ?? self::milestone_template() );
		$e['location_status']   = 'provisional';
		$e['travel_authorized'] = false;
		$e['post_id']           = 0;
		$e['post_status']       = 'seed';
		return $e;
	}

	/**
	 * @return array summary counts.
	 */
	public static function run( bool $publish = false ): array {
		$json    = self::seed_json( 'expeditions.json' );
		$summary = array( 'expeditions_created' => 0, 'budget_lines' => 0, 'episodes_created' => 0, 'relics_created' => 0 );
		$status  = $publish ? 'publish' : 'draft';

		foreach ( $json['expeditions'] ?? array() as $e ) {
			$lines = (array) ( $e['budget_lines'] ?? array() );
			$data  = self::normalise( $e, $json );
			unset( $data['post_id'], $data['post_status'] );
			$existing_id = Expeditions::find_post_id( (string) $e['id'] );
			if ( $existing_id ) {
				// Non-destructive: add seed keys the stored record lacks (e.g. season), never overwrite edits.
				$stored = (array) get_post_meta( $existing_id, '_roh_expedition', true );
				$merged = $stored + $data;
				if ( $merged !== $stored ) {
					update_post_meta( $existing_id, '_roh_expedition', $merged );
				}
				continue;
			}
			$post_id = wp_insert_post(
				array(
					'post_type'    => 'roh_expedition',
					'post_status'  => $status,
					'post_title'   => sprintf( 'Expedition %s — %s', $e['id'], $e['title'] ),
					'post_name'    => $e['slug'],
					'post_excerpt' => $e['documentary_premise'],
					'post_content' => '<!-- wp:paragraph --><p>' . esc_html( $e['heritage_overview'] ) . '</p><!-- /wp:paragraph -->',
				),
				true
			);
			if ( is_wp_error( $post_id ) ) {
				continue;
			}
			update_post_meta( $post_id, '_roh_expedition_id', (string) $e['id'] );
			update_post_meta( $post_id, '_roh_expedition', $data );
			++$summary['expeditions_created'];
			if ( ! Budgets::for_expedition( (string) $e['id'] ) ) {
				foreach ( $lines as $l ) {
					Budgets::add_line( (string) $e['id'], (string) $l['category'], (string) $l['label'], (int) $l['estimate'], 'placeholder', $data['currency'] );
					++$summary['budget_lines'];
				}
			}
		}
		Expeditions::flush();

		foreach ( self::seed_json( 'episodes.json' )['episodes'] ?? array() as $ep ) {
			if ( get_page_by_path( $ep['slug'], OBJECT, 'roh_episode' ) ) {
				continue;
			}
			$pid = wp_insert_post( array( 'post_type' => 'roh_episode', 'post_status' => $status, 'post_title' => $ep['title'], 'post_name' => $ep['slug'], 'menu_order' => (int) $ep['episode_number'] ), true );
			if ( ! is_wp_error( $pid ) ) {
				update_post_meta( $pid, '_roh_episode', $ep );
				update_post_meta( $pid, '_roh_expedition_id', $ep['expedition_id'] );
				update_post_meta( $pid, '_roh_production_status', $ep['production_status'] );
				++$summary['episodes_created'];
			}
		}

		foreach ( self::seed_json( 'relics.json' )['relics'] ?? array() as $r ) {
			$slug = sanitize_title( $r['expedition_id'] . '-' . $r['name'] );
			if ( get_page_by_path( $slug, OBJECT, 'roh_relic' ) ) {
				continue;
			}
			$pid = wp_insert_post( array( 'post_type' => 'roh_relic', 'post_status' => $status, 'post_title' => $r['name'], 'post_name' => $slug ), true );
			if ( ! is_wp_error( $pid ) ) {
				update_post_meta( $pid, '_roh_relic', $r );
				update_post_meta( $pid, '_roh_expedition_id', $r['expedition_id'] );
				update_post_meta( $pid, '_roh_provenance_status', 'not_sourced' );
				++$summary['relics_created'];
			}
		}

		Milestones::recalculate();
		Audit::log( 'seed_run', 'seed', '', $summary );
		return $summary;
	}

	/**
	 * Post clearly flagged demo ledger entries (is_demo = 1) through the real ledger pipeline.
	 * Never used when real entries exist; never shown without the DEMO DATA label.
	 */
	public static function demo_ledger(): array {
		if ( Ledger::has_real_entries() ) {
			return array( 'skipped' => 'real ledger entries exist' );
		}
		mt_srand( 2026 );
		$order_id = 900000;
		$posted   = 0;
		$prices   = array( 'TEE' => array( 4500, 1400 ), 'HOOD' => array( 8500, 2800 ), 'PANT' => array( 7500, 2400 ), 'SET' => array( 15000, 5200 ), 'FULL' => array( 18500, 6600 ) );
		$weights  = array( '001' => 34, '002' => 22, '003' => 18, '004' => 6 );
		foreach ( $weights as $exp => $n ) {
			for ( $i = 0; $i < $n; $i++ ) {
				$type = array_rand( $prices );
				$qty  = 1;
				++$order_id;
				$snap = array(
					'order_id'      => $order_id,
					'currency'      => 'USD',
					'payment_state' => 'paid',
					'fulfilled'     => true,
					'customer_ref'  => hash( 'sha256', 'demo-customer-' . mt_rand( 1, 120 ) ),
					'is_demo'       => true,
					'lines'         => array(
						array( 'line_id' => 1, 'expedition_id' => $exp, 'product_id' => 0, 'sku' => "ROH-{$exp}-{$type}-BLK-M", 'qty' => $qty, 'subtotal' => $prices[ $type ][0], 'total' => $prices[ $type ][0], 'refunded_amount' => 0, 'refunded_qty' => 0, 'unit_cost' => $prices[ $type ][1], 'cost_is_estimate' => true ),
					),
				);
				$posted += count( Ledger::sync_order( $snap, 'demo:seed' ) );
				if ( mt_rand( 1, 10 ) <= 8 ) {
					Ledger::mark_order_settled( $order_id, 'demo:seed' );
				}
			}
		}
		return array( 'demo_entries' => $posted );
	}
}
