<?php
/**
 * Plugin Name: BATHTUB CEOs · Episode import (one-time)
 * Description: Moves the bundled Season 1 episode files into the private episodes folder on activation. Deactivate and delete it afterwards.
 * Version: 1.1.0
 * Author: BATHTUB CEOs
 *
 * Episode videos must never sit at a public URL. This plugin ships them as
 * opaque .bin files, and on activation:
 *   - moves each one into BC_Episodes::dir() under an unguessable name,
 *   - adds its poster to the media library (posters are public artwork),
 *   - fills in that episode's title, summary, length and free flag,
 *   - writes every step to the BATHTUB CEOs audit log,
 *   - deletes its own payload and records the result in this header.
 * A manifest entry with "poster_only" replaces just that episode's poster and
 * keeps its video, text, length and free/locked state.
 * It changes nothing else: other episodes, the Season pass and the unlock
 * rules stay as they are.
 *
 * @package BathtubCEOsEpisodeImport
 */

defined( 'ABSPATH' ) || exit;

register_activation_hook( __FILE__, 'bc_episode_import_run' );

function bc_episode_import_run(): void {
	$report = array();
	$man    = __DIR__ . '/manifest.json';
	if ( ! class_exists( 'BC_Episodes' ) || ! class_exists( 'BC_Audit_Log' ) ) {
		bc_episode_import_report( array( 'BATHTUB CEOs Core is not active: nothing imported.' ) );
		return;
	}
	// Only someone allowed to activate plugins can reach this hook; on WordPress.com
	// hosted sites activation runs without a signed-in user, so no capability check here.
	if ( ! is_file( $man ) ) {
		bc_episode_import_report( array( 'Nothing to import.' ) );
		return;
	}
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';

	$items = json_decode( (string) file_get_contents( $man ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	$dir   = BC_Episodes::dir();
	$data  = get_option( BC_Episodes::OPTION );
	$data  = is_array( $data ) ? $data : array();

	foreach ( (array) $items as $it ) {
		$n   = (int) ( $it['n'] ?? 0 );
		if ( ! empty( $it['poster_only'] ) ) {
			$report[] = bc_episode_import_poster_only( $n, $it, $data );
			continue;
		}
		$src = __DIR__ . '/payload/' . basename( (string) ( $it['video'] ?? '' ) );
		if ( $n < 1 || $n > BC_Episodes::COUNT || ! is_file( $src ) ) {
			$report[] = "E{$n}: payload missing";
			continue;
		}
		$target = sprintf( 's%d-e%02d-%s.mp4', BC_Episodes::SEASON, $n, bin2hex( random_bytes( 16 ) ) );
		if ( ! @rename( $src, $dir . '/' . $target ) ) { // phpcs:ignore WordPress.PHP.NoSilencedErrors
			if ( ! @copy( $src, $dir . '/' . $target ) ) { // phpcs:ignore WordPress.PHP.NoSilencedErrors
				$report[] = "E{$n}: could not write to the private folder";
				continue;
			}
			wp_delete_file( $src );
		}
		BC_Audit_Log::record( 'episodes.file_uploaded', 'episode', $n, array( 'file' => $target, 'via' => 'episode-import plugin' ) );

		$poster = (int) ( $data['episodes'][ $n ]['poster'] ?? 0 );
		$psrc   = __DIR__ . '/payload/' . basename( (string) ( $it['poster'] ?? '' ) );
		if ( is_file( $psrc ) ) {
			$tmp = wp_tempnam( 'bc-poster' );
			copy( $psrc, $tmp );
			$id = media_handle_sideload(
				array( 'name' => sprintf( 'bathtub-ceos-s1-e%02d-poster.jpg', $n ), 'tmp_name' => $tmp ),
				0,
				(string) ( $it['title'] ?? '' )
			);
			if ( is_wp_error( $id ) ) {
				wp_delete_file( $tmp );
			} else {
				$poster = (int) $id;
				update_post_meta( $poster, '_wp_attachment_image_alt', sprintf( 'BATHTUB CEOs Season 1, Episode %d: %s', $n, (string) ( $it['title'] ?? '' ) ) );
			}
			wp_delete_file( $psrc );
		}

		$data['episodes'][ $n ] = array(
			'title'   => sanitize_text_field( (string) ( $it['title'] ?? '' ) ),
			'summary' => sanitize_textarea_field( (string) ( $it['summary'] ?? '' ) ),
			'minutes' => min( 600, absint( $it['minutes'] ?? 0 ) ),
			'poster'  => $poster,
			'file'    => $target,
			'free'    => ! empty( $it['free'] ),
		);
		$report[] = sprintf( 'E%d imported (%s, poster %d)', $n, ! empty( $it['free'] ) ? 'free' : 'locked', $poster );
	}

	update_option( BC_Episodes::OPTION, $data, false );
	$eps = BC_Episodes::data()['episodes'];
	BC_Audit_Log::record(
		'episodes.saved',
		'season',
		BC_Episodes::SEASON,
		array(
			'ready' => count( array_filter( wp_list_pluck( $eps, 'file' ) ) ),
			'free'  => array_keys( array_filter( wp_list_pluck( $eps, 'free' ) ) ),
			'via'   => 'episode-import plugin',
		)
	);
	wp_delete_file( $man );
	bc_episode_import_report( $report );
}

/** Replaces one episode's poster; everything else in its row stays as it is. */
function bc_episode_import_poster_only( int $n, array $it, array &$data ): string {
	$psrc = __DIR__ . '/payload/' . basename( (string) ( $it['poster'] ?? '' ) );
	if ( $n < 1 || $n > BC_Episodes::COUNT || empty( $data['episodes'][ $n ] ) || ! is_file( $psrc ) ) {
		return "E{$n}: poster payload missing or episode not set up";
	}
	$old   = (int) ( $data['episodes'][ $n ]['poster'] ?? 0 );
	$title = (string) ( $data['episodes'][ $n ]['title'] ?? '' );
	$tmp   = wp_tempnam( 'bc-poster' );
	copy( $psrc, $tmp );
	$id = media_handle_sideload( array( 'name' => sprintf( 'bathtub-ceos-s1-e%02d-poster.jpg', $n ), 'tmp_name' => $tmp ), 0, $title );
	wp_delete_file( $psrc );
	if ( is_wp_error( $id ) ) {
		wp_delete_file( $tmp );
		return "E{$n}: poster upload failed (" . $id->get_error_message() . ')';
	}
	update_post_meta( (int) $id, '_wp_attachment_image_alt', sanitize_text_field( (string) ( $it['alt'] ?? sprintf( 'BATHTUB CEOs Season 1, Episode %d: %s', $n, $title ) ) ) );
	$data['episodes'][ $n ]['poster'] = (int) $id;
	BC_Audit_Log::record( 'episodes.poster_changed', 'episode', $n, array( 'from' => $old, 'to' => (int) $id, 'via' => 'episode-import plugin' ) );
	return sprintf( 'E%d poster replaced (%d -> %d)', $n, $old, (int) $id );
}

/** Writes the result into this plugin's description, so it shows in the plugin list. */
function bc_episode_import_report( array $lines ): void {
	$self = __FILE__;
	$src  = (string) file_get_contents( $self ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	$desc = 'Import ran ' . gmdate( 'Y-m-d H:i' ) . ' UTC: ' . implode( '; ', $lines ) . '. Deactivate and delete this plugin.';
	$src  = preg_replace( '/^ \* Description: .*$/m', ' * Description: ' . str_replace( array( '*/', "\n" ), '', $desc ), $src, 1 );
	file_put_contents( $self, $src ); // phpcs:ignore WordPress.WP.AlternativeFunctions
}
