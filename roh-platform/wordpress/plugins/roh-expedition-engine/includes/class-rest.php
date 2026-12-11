<?php
/**
 * REST API: namespace roh/v1.
 *
 * Public (read-only, rate-limited, no customer or sensitive financial data):
 *   GET /expeditions, /expeditions/{id}, /expeditions/{id}/milestones, /episodes, /relics, /stats
 * Private (capability-checked server-side, audited):
 *   GET  /admin/dashboard                       roh_view_dashboard (+ roh_manage_finances for money detail)
 *   GET  /admin/ledger                          roh_manage_finances   (?format=csv for export)
 *   POST /admin/ledger/settle                   roh_manage_finances   (cash reconciliation)
 *   POST /admin/ledger/reconcile                roh_manage_finances
 *   POST /admin/expeditions/{id}/milestones/{key}  roh_manage_expeditions (+ roh_approve_expenses to approve)
 *   POST /admin/budgets/{line}                  roh_approve_expenses
 *   POST /admin/settings                        roh_manage_finances
 * Webhook:
 *   POST /webhooks/settlement                   HMAC signature (see Webhooks)
 *
 * /admin/agents, /admin/tasks and /admin/approvals are provided by the roh-agent-hq plugin.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || exit;

final class Rest {

	public const NS = 'roh/v1';

	public static function register(): void {
		$id_arg = array(
			'id' => array(
				'type'              => 'string',
				'required'          => true,
				'validate_callback' => fn( $v ) => is_string( $v ) && (bool) preg_match( '/^\d{3}$/', $v ),
			),
		);

		register_rest_route( self::NS, '/expeditions', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'expeditions' ),
			'permission_callback' => array( __CLASS__, 'public_permission' ),
			'args'                => array(
				'status' => array( 'type' => 'string', 'enum' => Expeditions::STATUSES ),
			),
		) );
		register_rest_route( self::NS, '/expeditions/(?P<id>\d{3})', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'expedition' ),
			'permission_callback' => array( __CLASS__, 'public_permission' ),
			'args'                => $id_arg,
		) );
		register_rest_route( self::NS, '/expeditions/(?P<id>\d{3})/milestones', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'milestones' ),
			'permission_callback' => array( __CLASS__, 'public_permission' ),
			'args'                => $id_arg,
		) );
		register_rest_route( self::NS, '/episodes', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'episodes' ),
			'permission_callback' => array( __CLASS__, 'public_permission' ),
		) );
		register_rest_route( self::NS, '/relics', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'relics' ),
			'permission_callback' => array( __CLASS__, 'public_permission' ),
		) );
		register_rest_route( self::NS, '/stats', array(
			'methods'             => 'GET',
			'callback'            => fn() => rest_ensure_response( Funding::platform_stats() ),
			'permission_callback' => array( __CLASS__, 'public_permission' ),
		) );

		register_rest_route( self::NS, '/admin/dashboard', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'admin_dashboard' ),
			'permission_callback' => self::cap( 'roh_view_dashboard' ),
		) );
		register_rest_route( self::NS, '/admin/ledger', array(
			'methods'             => 'GET',
			'callback'            => array( __CLASS__, 'admin_ledger' ),
			'permission_callback' => self::cap( 'roh_manage_finances' ),
			'args'                => array(
				'expedition_id'         => array( 'type' => 'string', 'pattern' => '^\d{3}$' ),
				'order_id'              => array( 'type' => 'integer', 'minimum' => 1 ),
				'transaction_status'    => array( 'type' => 'string', 'enum' => array( 'sale', 'refund', 'chargeback', 'reversal', 'adjustment' ) ),
				'settlement_status'     => array( 'type' => 'string', 'enum' => array( 'pending', 'settled' ) ),
				'reconciliation_status' => array( 'type' => 'string', 'enum' => array( 'unreconciled', 'reconciled', 'disputed' ) ),
				'page'                  => array( 'type' => 'integer', 'minimum' => 1, 'default' => 1 ),
				'per_page'              => array( 'type' => 'integer', 'minimum' => 1, 'maximum' => 500, 'default' => 50 ),
				'format'                => array( 'type' => 'string', 'enum' => array( 'json', 'csv' ), 'default' => 'json' ),
			),
		) );
		register_rest_route( self::NS, '/admin/ledger/settle', array(
			'methods'             => 'POST',
			'callback'            => array( __CLASS__, 'admin_settle' ),
			'permission_callback' => self::cap( 'roh_manage_finances', true ),
			'args'                => array(
				'order_ids' => array( 'type' => 'array', 'items' => array( 'type' => 'integer' ), 'required' => true, 'maxItems' => 500 ),
				'reference' => array( 'type' => 'string', 'required' => true, 'minLength' => 3, 'maxLength' => 64 ),
			),
		) );
		register_rest_route( self::NS, '/admin/ledger/reconcile', array(
			'methods'             => 'POST',
			'callback'            => array( __CLASS__, 'admin_reconcile' ),
			'permission_callback' => self::cap( 'roh_manage_finances', true ),
			'args'                => array(
				'entry_ids' => array( 'type' => 'array', 'items' => array( 'type' => 'integer' ), 'required' => true, 'maxItems' => 1000 ),
				'status'    => array( 'type' => 'string', 'enum' => array( 'unreconciled', 'reconciled', 'disputed' ), 'required' => true ),
				'note'      => array( 'type' => 'string', 'maxLength' => 500, 'default' => '' ),
			),
		) );
		register_rest_route( self::NS, '/admin/expeditions/(?P<id>\d{3})/milestones/(?P<key>[a-z_]{2,32})', array(
			'methods'             => 'POST',
			'callback'            => array( __CLASS__, 'admin_milestone' ),
			'permission_callback' => self::cap( 'roh_manage_expeditions', true ),
			'args'                => array(
				'to'   => array( 'type' => 'string', 'enum' => Milestones::STATUSES, 'required' => true ),
				'note' => array( 'type' => 'string', 'maxLength' => 2000, 'default' => '' ),
			),
		) );
		register_rest_route( self::NS, '/admin/budgets/(?P<line>\d+)', array(
			'methods'             => 'POST',
			'callback'            => array( __CLASS__, 'admin_budget' ),
			'permission_callback' => self::cap( 'roh_approve_expenses', true ),
			'args'                => array(
				'kind'         => array( 'type' => 'string', 'enum' => array( 'commit', 'spend', 'cancel' ), 'required' => true ),
				'amount'       => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
				'approval_ref' => array( 'type' => 'string', 'maxLength' => 64, 'default' => '' ),
				'note'         => array( 'type' => 'string', 'maxLength' => 2000, 'default' => '' ),
			),
		) );
		register_rest_route( self::NS, '/admin/settings', array(
			'methods'             => 'POST',
			'callback'            => fn( \WP_REST_Request $r ) => rest_ensure_response( Settings::update( (array) $r->get_json_params() ) ),
			'permission_callback' => self::cap( 'roh_manage_finances', true ),
		) );

		register_rest_route( self::NS, '/webhooks/settlement', array(
			'methods'             => 'POST',
			'callback'            => array( Webhooks::class, 'handle' ),
			'permission_callback' => function () {
				// Authentication is the HMAC signature verified in the handler; rate limit here.
				return Rate_Limiter::hit( 'webhook|' . Rate_Limiter::client_key(), 120 ) ? true : new \WP_Error( 'roh_rate_limited', 'Too many requests.', array( 'status' => 429 ) );
			},
		) );
	}

	/** Capability check factory; write routes are also rate-limited per user. */
	public static function cap( string $cap, bool $write = false ): callable {
		return function () use ( $cap, $write ) {
			if ( ! current_user_can( $cap ) ) {
				return new \WP_Error( 'rest_forbidden', 'You do not have permission to do that.', array( 'status' => is_user_logged_in() ? 403 : 401 ) );
			}
			if ( $write && ! Rate_Limiter::hit( 'admin-write|' . Rate_Limiter::client_key(), 60 ) ) {
				return new \WP_Error( 'roh_rate_limited', 'Too many requests.', array( 'status' => 429 ) );
			}
			return true;
		};
	}

	public static function public_permission() {
		$limit = (int) Settings::get( 'public_rate_limit' );
		if ( $limit > 0 && ! current_user_can( 'roh_view_dashboard' ) && ! Rate_Limiter::hit( 'public|' . Rate_Limiter::client_key(), $limit ) ) {
			return new \WP_Error( 'roh_rate_limited', 'Too many requests.', array( 'status' => 429 ) );
		}
		return true;
	}

	private static function public_expedition( array $e ): array {
		$pub            = Expeditions::to_public( $e );
		$pub['funding'] = Funding::summary( $pub['id'] );
		return $pub;
	}

	public static function expeditions( \WP_REST_Request $r ) {
		$list = Expeditions::public_list();
		if ( $r['status'] ) {
			$list = array_filter( $list, fn( $e ) => $e['status'] === $r['status'] );
		}
		return rest_ensure_response( array_values( array_map( array( __CLASS__, 'public_expedition' ), $list ) ) );
	}

	public static function expedition( \WP_REST_Request $r ) {
		$e = Expeditions::get_raw( (string) $r['id'] );
		if ( ! $e || ! Expeditions::is_publicly_visible( $e ) ) {
			return new \WP_Error( 'roh_not_found', 'Expedition not found.', array( 'status' => 404 ) );
		}
		$out               = self::public_expedition( $e );
		$out['milestones'] = Milestones::for_expedition( $out['id'] );
		return rest_ensure_response( $out );
	}

	public static function milestones( \WP_REST_Request $r ) {
		$e = Expeditions::get_raw( (string) $r['id'] );
		if ( ! $e || ! Expeditions::is_publicly_visible( $e ) ) {
			return new \WP_Error( 'roh_not_found', 'Expedition not found.', array( 'status' => 404 ) );
		}
		return rest_ensure_response( Milestones::for_expedition( (string) $r['id'] ) );
	}

	public static function episodes() {
		return rest_ensure_response( Content::episodes() );
	}

	public static function relics() {
		return rest_ensure_response( Content::relics() );
	}

	public static function admin_dashboard() {
		$data = Funding::owner_dashboard();
		if ( ! current_user_can( 'roh_manage_finances' ) ) {
			// Viewers without finance rights get progress only, not cost structure.
			unset( $data['settings'] );
			foreach ( $data['expeditions'] as &$e ) {
				unset( $e['budget_lines'] );
			}
		}
		$data['woocommerce_active'] = class_exists( 'WooCommerce' );
		$data['recent_audit']       = current_user_can( 'roh_manage_finances' ) ? Audit::recent( 20 ) : array();
		return rest_ensure_response( $data );
	}

	public static function admin_ledger( \WP_REST_Request $r ) {
		$args = array_filter(
			array(
				'expedition_id'         => $r['expedition_id'],
				'order_id'              => $r['order_id'],
				'transaction_status'    => $r['transaction_status'],
				'settlement_status'     => $r['settlement_status'],
				'reconciliation_status' => $r['reconciliation_status'],
				'page'                  => $r['page'],
				'per_page'              => $r['per_page'],
			)
		);
		if ( 'csv' === $r['format'] ) {
			$res = new \WP_REST_Response( Ledger::export_csv( $args ) );
			$res->header( 'Content-Type', 'text/csv; charset=utf-8' );
			$res->header( 'Content-Disposition', 'attachment; filename="roh-ledger-' . gmdate( 'Ymd-His' ) . '.csv"' );
			return $res;
		}
		$q = Ledger::query( $args );
		foreach ( $q['rows'] as &$row ) {
			unset( $row['customer_ref'] ); // Never expose even hashed customer refs via API.
		}
		return rest_ensure_response( $q );
	}

	public static function admin_settle( \WP_REST_Request $r ) {
		$n = 0;
		foreach ( (array) $r['order_ids'] as $oid ) {
			$n += Ledger::mark_order_settled( absint( $oid ), 'reconciliation:' . sanitize_text_field( (string) $r['reference'] ) );
		}
		return rest_ensure_response( array( 'settled_entries' => $n ) );
	}

	public static function admin_reconcile( \WP_REST_Request $r ) {
		return rest_ensure_response( array( 'updated' => Ledger::set_reconciliation( (array) $r['entry_ids'], (string) $r['status'], (string) $r['note'] ) ) );
	}

	public static function admin_milestone( \WP_REST_Request $r ) {
		$res = Milestones::transition( (string) $r['id'], (string) $r['key'], (string) $r['to'], (string) $r['note'] );
		return is_wp_error( $res ) ? $res : rest_ensure_response( Milestones::for_expedition( (string) $r['id'] ) );
	}

	public static function admin_budget( \WP_REST_Request $r ) {
		$res = Budgets::record( (int) $r['line'], (string) $r['kind'], (int) $r['amount'], (string) $r['approval_ref'], (string) $r['note'] );
		return is_wp_error( $res ) ? $res : rest_ensure_response( array( 'ok' => true ) );
	}
}
