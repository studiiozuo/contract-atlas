<?php
/**
 * Free community votes on future expedition proposals.
 *
 * Storage choice (documented): proposals live in the option `roh_passport_proposals`
 *   array( 'round' => '2027-r1', 'open' => true, 'proposals' => array( array( 'key', 'title', 'summary' ) ) )
 * edited under Settings → ROH Passport. One vote per user per round is stored as user meta
 * `roh_pp_vote_{round}` (added with $unique = true so a second vote is rejected atomically).
 * Votes are free and never require a purchase. Proposals are ideas only — a vote does not
 * commit ROH to any destination, and all destinations remain provisional until research review.
 *
 * @package ROH\Passport
 */

defined( 'ABSPATH' ) || exit;

/**
 * Current proposal round (sanitized).
 */
function roh_passport_get_proposals(): array {
	$raw   = get_option( 'roh_passport_proposals', array() );
	$raw   = is_array( $raw ) ? $raw : array();
	$round = sanitize_key( (string) ( $raw['round'] ?? '' ) );
	$items = array();
	foreach ( (array) ( $raw['proposals'] ?? array() ) as $p ) {
		if ( ! is_array( $p ) || empty( $p['key'] ) || empty( $p['title'] ) ) {
			continue;
		}
		$items[] = array(
			'key'     => sanitize_key( $p['key'] ),
			'title'   => sanitize_text_field( $p['title'] ),
			'summary' => sanitize_text_field( $p['summary'] ?? '' ),
		);
	}
	return array(
		'round'     => $round,
		'open'      => '' !== $round && ! empty( $raw['open'] ) && ! empty( $items ),
		'proposals' => $items,
	);
}

/**
 * Meta key for a round.
 */
function roh_passport_vote_meta_key( string $round ): string {
	return 'roh_pp_vote_' . sanitize_key( $round );
}

/**
 * Cast a vote.
 *
 * @return true|WP_Error
 */
function roh_passport_cast_vote( int $user_id, string $proposal_key ) {
	if ( $user_id <= 0 ) {
		return new WP_Error( 'roh_passport_login_required', 'Please log in to vote.', array( 'status' => 401 ) );
	}
	$data = roh_passport_get_proposals();
	if ( ! $data['open'] ) {
		return new WP_Error( 'roh_passport_round_closed', 'Voting is not open right now.', array( 'status' => 409 ) );
	}
	$proposal_key = sanitize_key( $proposal_key );
	if ( ! in_array( $proposal_key, wp_list_pluck( $data['proposals'], 'key' ), true ) ) {
		return new WP_Error( 'roh_passport_unknown_proposal', 'Unknown proposal.', array( 'status' => 400 ) );
	}
	$added = add_user_meta( $user_id, roh_passport_vote_meta_key( $data['round'] ), $proposal_key, true );
	if ( ! $added ) {
		return new WP_Error( 'roh_passport_already_voted', 'You have already voted in this round.', array( 'status' => 409 ) );
	}
	do_action( 'roh_passport_vote_cast', $user_id, $data['round'], $proposal_key );
	return true;
}

/**
 * Votes a user has cast (round => proposal key).
 */
function roh_passport_user_votes( int $user_id ): array {
	$out = array();
	foreach ( (array) get_user_meta( $user_id ) as $key => $values ) {
		if ( 0 === strpos( $key, 'roh_pp_vote_' ) && ! empty( $values[0] ) ) {
			$out[ substr( $key, strlen( 'roh_pp_vote_' ) ) ] = (string) $values[0];
		}
	}
	return $out;
}

/**
 * Aggregate tally for the current round (counts only, no voter identities).
 */
function roh_passport_vote_tally(): array {
	global $wpdb;
	$data = roh_passport_get_proposals();
	if ( '' === $data['round'] ) {
		return array();
	}
	$rows  = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT meta_value AS proposal, COUNT(*) AS votes FROM {$wpdb->usermeta} WHERE meta_key = %s GROUP BY meta_value",
			roh_passport_vote_meta_key( $data['round'] )
		),
		ARRAY_A
	);
	$tally = array_fill_keys( wp_list_pluck( $data['proposals'], 'key' ), 0 );
	foreach ( (array) $rows as $r ) {
		if ( isset( $tally[ $r['proposal'] ] ) ) {
			$tally[ $r['proposal'] ] = (int) $r['votes'];
		}
	}
	return $tally;
}
