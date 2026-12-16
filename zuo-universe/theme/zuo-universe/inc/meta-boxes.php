<?php
/**
 * Schema-driven meta boxes for every Zuo post type.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'add_meta_boxes',
	static function () {
		foreach ( array_keys( zuo_fields() ) as $type ) {
			add_meta_box( 'zuo_fields', __( 'Zuo Universe details', 'zuo-universe' ), 'zuo_render_meta_box', $type, 'normal', 'high' );
		}
		add_meta_box( 'zuo_inquiry', __( 'Inquiry', 'zuo-universe' ), 'zuo_render_inquiry_box', 'zuo_inquiry', 'normal', 'high' );
	}
);

/** Render the fields of a post. */
function zuo_render_meta_box( WP_Post $post ): void {
	wp_nonce_field( 'zuo_save_fields', 'zuo_fields_nonce' );
	echo '<div class="zuo-fields">';
	foreach ( zuo_fields_for( $post->post_type ) as $key => $field ) {
		$id    = 'zuo_' . $key;
		$value = get_post_meta( $post->ID, $id, true );
		if ( '' === $value && isset( $field['default'] ) ) {
			$value = $field['default'];
		}
		echo '<p class="zuo-field zuo-field--' . esc_attr( $field['type'] ) . '">';
		if ( 'checkbox' === $field['type'] ) {
			printf(
				'<label><input type="checkbox" name="%1$s" value="1" %2$s> %3$s</label>',
				esc_attr( $id ),
				checked( (int) $value, 1, false ),
				esc_html( $field['label'] )
			);
			echo '</p>';
			continue;
		}
		printf( '<label for="%1$s"><strong>%2$s</strong></label><br>', esc_attr( $id ), esc_html( $field['label'] ) );
		switch ( $field['type'] ) {
			case 'textarea':
				printf( '<textarea class="widefat" rows="4" id="%1$s" name="%1$s">%2$s</textarea>', esc_attr( $id ), esc_textarea( (string) $value ) );
				break;
			case 'select':
				printf( '<select id="%1$s" name="%1$s">', esc_attr( $id ) );
				foreach ( zuo_choices( $field['choices'] ) as $k => $label ) {
					printf( '<option value="%1$s" %2$s>%3$s</option>', esc_attr( $k ), selected( (string) $value, (string) $k, false ), esc_html( $label ) );
				}
				echo '</select>';
				break;
			case 'post':
				$posts = get_posts(
					array(
						'post_type'      => $field['post_type'],
						'posts_per_page' => 200,
						'post_status'    => array( 'publish', 'draft', 'private' ),
						'orderby'        => 'title',
						'order'          => 'ASC',
					)
				);
				printf( '<select id="%1$s" name="%1$s"><option value="0">—</option>', esc_attr( $id ) );
				foreach ( $posts as $p ) {
					printf( '<option value="%1$d" %2$s>%3$s</option>', (int) $p->ID, selected( (int) $value, $p->ID, false ), esc_html( get_the_title( $p ) ) );
				}
				echo '</select>';
				break;
			case 'media':
				$thumb = $value ? wp_get_attachment_image( (int) $value, 'thumbnail', false, array( 'style' => 'display:block;max-width:120px;height:auto;margin:4px 0' ) ) : '';
				printf(
					'<span class="zuo-media">%3$s<input type="number" min="0" class="small-text" id="%1$s" name="%1$s" value="%2$s"> <button type="button" class="button zuo-media-pick" data-target="%1$s">%4$s</button></span>',
					esc_attr( $id ),
					esc_attr( (string) $value ),
					$thumb, // phpcs:ignore WordPress.Security.EscapeOutput -- core image markup.
					esc_html__( 'Choose from Media Library', 'zuo-universe' )
				);
				break;
			case 'number':
				printf( '<input type="number" step="any" id="%1$s" name="%1$s" value="%2$s">', esc_attr( $id ), esc_attr( (string) $value ) );
				break;
			case 'url':
				printf( '<input type="url" class="widefat" id="%1$s" name="%1$s" value="%2$s">', esc_attr( $id ), esc_attr( (string) $value ) );
				break;
			default:
				printf( '<input type="text" class="widefat" id="%1$s" name="%1$s" value="%2$s">', esc_attr( $id ), esc_attr( (string) $value ) );
		}
		echo '</p>';
	}
	echo '</div>';
}

/** Save fields. */
add_action(
	'save_post',
	static function ( int $post_id, WP_Post $post ) {
		if ( ! isset( $_POST['zuo_fields_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['zuo_fields_nonce'] ) ), 'zuo_save_fields' ) ) {
			return;
		}
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		foreach ( zuo_fields_for( $post->post_type ) as $key => $field ) {
			$name = 'zuo_' . $key;
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- sanitised by zuo_sanitize_field.
			$raw = isset( $_POST[ $name ] ) ? wp_unslash( $_POST[ $name ] ) : ( 'checkbox' === $field['type'] ? 0 : null );
			if ( null === $raw ) {
				continue;
			}
			update_post_meta( $post_id, $name, zuo_sanitize_field( $field, $raw ) );
		}
	},
	10,
	2
);

/** Read-only inquiry view with status control. */
function zuo_render_inquiry_box( WP_Post $post ): void {
	wp_nonce_field( 'zuo_inquiry_state', 'zuo_inquiry_nonce' );
	$rows = array(
		'pathway' => __( 'Pathway', 'zuo-universe' ),
		'name'    => __( 'Name', 'zuo-universe' ),
		'email'   => __( 'Email', 'zuo-universe' ),
		'company' => __( 'Company', 'zuo-universe' ),
		'service' => __( 'Service', 'zuo-universe' ),
		'budget'  => __( 'Budget', 'zuo-universe' ),
		'message' => __( 'Project description', 'zuo-universe' ),
		'consent' => __( 'Privacy consent', 'zuo-universe' ),
		'source'  => __( 'Submitted from', 'zuo-universe' ),
	);
	echo '<table class="widefat striped"><tbody>';
	foreach ( $rows as $k => $label ) {
		$v = (string) get_post_meta( $post->ID, 'zuo_inq_' . $k, true );
		if ( 'email' === $k && is_email( $v ) ) {
			$v = '<a href="mailto:' . esc_attr( $v ) . '">' . esc_html( $v ) . '</a>';
		} elseif ( 'consent' === $k ) {
			$v = $v ? esc_html__( 'Yes', 'zuo-universe' ) : esc_html__( 'No', 'zuo-universe' );
		} else {
			$v = nl2br( esc_html( $v ) );
		}
		printf( '<tr><th style="width:180px">%1$s</th><td>%2$s</td></tr>', esc_html( $label ), $v ); // phpcs:ignore WordPress.Security.EscapeOutput
	}
	echo '</tbody></table>';
	$state = get_post_meta( $post->ID, 'zuo_inq_state', true ) ?: 'new';
	echo '<p><label for="zuo_inq_state"><strong>' . esc_html__( 'Status', 'zuo-universe' ) . '</strong></label> <select name="zuo_inq_state" id="zuo_inq_state">';
	foreach ( zuo_choices( 'inquiry_state' ) as $k => $label ) {
		printf( '<option value="%1$s" %2$s>%3$s</option>', esc_attr( $k ), selected( $state, $k, false ), esc_html( $label ) );
	}
	echo '</select></p>';
}

add_action(
	'save_post_zuo_inquiry',
	static function ( int $post_id ) {
		if ( ! isset( $_POST['zuo_inquiry_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['zuo_inquiry_nonce'] ) ), 'zuo_inquiry_state' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) || ! isset( $_POST['zuo_inq_state'] ) ) {
			return;
		}
		$state = sanitize_key( wp_unslash( $_POST['zuo_inq_state'] ) );
		if ( array_key_exists( $state, zuo_choices( 'inquiry_state' ) ) ) {
			update_post_meta( $post_id, 'zuo_inq_state', $state );
		}
	}
);

/** Media picker script for meta boxes. */
add_action(
	'admin_enqueue_scripts',
	static function ( string $hook ) {
		if ( ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
			return;
		}
		$screen = get_current_screen();
		if ( ! $screen || ! array_key_exists( $screen->post_type, zuo_fields() ) ) {
			return;
		}
		wp_enqueue_media();
		wp_add_inline_script(
			'jquery-core',
			"jQuery(function($){\$(document).on('click','.zuo-media-pick',function(e){e.preventDefault();var t=\$('#'+\$(this).data('target'));var f=wp.media({title:'Select media',multiple:false});f.on('select',function(){t.val(f.state().get('selection').first().get('id'));});f.open();});});"
		);
	}
);
