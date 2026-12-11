<?php
/**
 * WordPress Abilities API registration (core since WordPress 6.9). Exposes read-only ROH abilities
 * that the official WordPress MCP Adapter can surface as MCP tools. Skipped on older WordPress.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Abilities {

	public static function init(): void {
		if ( ! function_exists( 'wp_register_ability' ) ) {
			return;
		}
		add_action( 'wp_abilities_api_categories_init', function () {
			if ( function_exists( 'wp_register_ability_category' ) ) {
				wp_register_ability_category( 'roh', array( 'label' => 'ROH — Relics of Humanity', 'description' => 'Expedition funding and content.' ) );
			}
		} );
		add_action( 'wp_abilities_api_init', array( __CLASS__, 'register' ) );
	}

	public static function register(): void {
		wp_register_ability(
			'roh/get-expeditions',
			array(
				'label'               => 'Get ROH expeditions',
				'description'         => 'List expeditions with public-safe funding summaries (settled vs pending).',
				'category'            => 'roh',
				'input_schema'        => array( 'type' => 'object', 'properties' => array( 'status' => array( 'type' => 'string', 'enum' => Expeditions::STATUSES ) ) ),
				'output_schema'       => array( 'type' => 'array' ),
				'execute_callback'    => function ( $input = array() ) {
					$list = roh_get_expeditions( array_filter( array( 'status' => $input['status'] ?? null ) ) );
					foreach ( $list as &$e ) {
						$e['funding'] = roh_get_funding_summary( $e['id'] );
					}
					return $list;
				},
				'permission_callback' => '__return_true',
				'meta'                => array( 'annotations' => array( 'readonly' => true ), 'mcp' => array( 'public' => true ) ),
			)
		);
		wp_register_ability(
			'roh/get-funding-summary',
			array(
				'label'               => 'Get expedition funding summary',
				'description'         => 'Settled allocation, pending allocation, committed and spent costs for one expedition.',
				'category'            => 'roh',
				'input_schema'        => array( 'type' => 'object', 'required' => array( 'expedition_id' ), 'properties' => array( 'expedition_id' => array( 'type' => 'string', 'pattern' => '^\d{3}$' ) ) ),
				'output_schema'       => array( 'type' => 'object' ),
				'execute_callback'    => fn( $input ) => roh_get_funding_summary( (string) $input['expedition_id'] ),
				'permission_callback' => '__return_true',
				'meta'                => array( 'annotations' => array( 'readonly' => true ), 'mcp' => array( 'public' => true ) ),
			)
		);
		wp_register_ability(
			'roh/get-owner-dashboard',
			array(
				'label'               => 'Get ROH owner dashboard',
				'description'         => 'Private financial dashboard. Requires roh_manage_finances.',
				'category'            => 'roh',
				'output_schema'       => array( 'type' => 'object' ),
				'execute_callback'    => fn() => Funding::owner_dashboard(),
				'permission_callback' => fn() => current_user_can( 'roh_manage_finances' ),
				'meta'                => array( 'annotations' => array( 'readonly' => true ), 'mcp' => array( 'public' => true ) ),
			)
		);
	}
}
