<?php
/**
 * Content architecture: custom post types, taxonomies and the field schema.
 *
 * The field schema below drives the admin meta boxes, REST exposure,
 * sanitisation and the JSON payload the 3D scenes read, so adding a field
 * here is all that is needed to make it editable.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** Shared choice lists. */
function zuo_choices( string $list ): array {
	$lists = array(
		'status'      => array(
			'completed'   => __( 'Completed', 'zuo-universe' ),
			'in-progress' => __( 'Work in progress', 'zuo-universe' ),
			'concept'     => __( 'Concept', 'zuo-universe' ),
			'pending'     => __( 'Awaiting founder confirmation', 'zuo-universe' ),
		),
		'environment' => array(
			''         => __( '— None —', 'zuo-universe' ),
			'studio'   => __( 'Animation Studio', 'zuo-universe' ),
			'lab'      => __( 'Engineering Laboratory', 'zuo-universe' ),
			'agency'   => __( 'PixelSpun Agency', 'zuo-universe' ),
			'gallery'  => __( 'IP Gallery', 'zuo-universe' ),
			'ventures' => __( 'Venture District', 'zuo-universe' ),
		),
		'agent_category' => array(
			'research'   => __( 'Research', 'zuo-universe' ),
			'creative'   => __( 'Creative', 'zuo-universe' ),
			'development'=> __( 'Development', 'zuo-universe' ),
			'marketing'  => __( 'Marketing', 'zuo-universe' ),
			'leadgen'    => __( 'Lead generation', 'zuo-universe' ),
			'qa'         => __( 'Quality assurance', 'zuo-universe' ),
			'analytics'  => __( 'Analytics', 'zuo-universe' ),
			'deployment' => __( 'Deployment', 'zuo-universe' ),
			'orchestration' => __( 'Orchestration', 'zuo-universe' ),
		),
		'reality'     => array(
			'working'   => __( 'Real working system', 'zuo-universe' ),
			'prototype' => __( 'Working prototype', 'zuo-universe' ),
			'simulated' => __( 'Simulated demonstration', 'zuo-universe' ),
		),
		'model'       => array(
			''             => __( '— None —', 'zuo-universe' ),
			'trading-card' => __( 'Trading card (bundled)', 'zuo-universe' ),
			'duffel-bag'   => __( 'Duffel bag (bundled)', 'zuo-universe' ),
			'vinyl-record' => __( 'Vinyl record (bundled)', 'zuo-universe' ),
			'custom'       => __( 'Custom GLB URL (below)', 'zuo-universe' ),
		),
		'skill_group' => array(
			'creative'  => __( 'Creative', 'zuo-universe' ),
			'technical' => __( 'Technical', 'zuo-universe' ),
			'craft'     => __( 'Craft & production', 'zuo-universe' ),
			'business'  => __( 'Business', 'zuo-universe' ),
		),
		'inquiry_path' => array(
			'hire'        => __( 'Hire Me', 'zuo-universe' ),
			'animation'   => __( 'Commission an Animation', 'zuo-universe' ),
			'ai-system'   => __( 'Build an AI System', 'zuo-universe' ),
			'partnership' => __( 'Discuss a Partnership', 'zuo-universe' ),
			'website'     => __( 'PixelSpun project', 'zuo-universe' ),
		),
		'budget'      => array(
			''          => __( 'Prefer not to say', 'zuo-universe' ),
			'under-2k'  => __( 'Under $2,000', 'zuo-universe' ),
			'2k-10k'    => __( '$2,000 – $10,000', 'zuo-universe' ),
			'10k-50k'   => __( '$10,000 – $50,000', 'zuo-universe' ),
			'50k-plus'  => __( '$50,000+', 'zuo-universe' ),
		),
		'inquiry_state' => array(
			'new'      => __( 'New', 'zuo-universe' ),
			'replied'  => __( 'Replied', 'zuo-universe' ),
			'archived' => __( 'Archived', 'zuo-universe' ),
			'spam'     => __( 'Spam', 'zuo-universe' ),
		),
	);
	return $lists[ $list ] ?? array();
}

/**
 * Post types. `public` false types are admin-only content blocks rendered
 * inside the environments.
 */
function zuo_post_types(): array {
	return array(
		'zuo_project'     => array( 'Projects', 'Project', 'projects', true, 'dashicons-portfolio' ),
		'zuo_series'      => array( 'Animation Series', 'Animation Series', 'series', true, 'dashicons-format-video' ),
		'zuo_episode'     => array( 'Episodes', 'Episode', 'episodes', true, 'dashicons-video-alt3' ),
		'zuo_case_study'  => array( 'Case Studies', 'Case Study', 'case-studies', true, 'dashicons-analytics' ),
		'zuo_venture'     => array( 'Ventures', 'Venture', 'ventures', true, 'dashicons-building' ),
		'zuo_agent'       => array( 'AI Agents', 'AI Agent', 'agents', true, 'dashicons-networking' ),
		'zuo_skill'       => array( 'Skills', 'Skill', 'skills', false, 'dashicons-chart-area' ),
		'zuo_character'   => array( 'Character Profiles', 'Character Profile', 'characters', true, 'dashicons-groups' ),
		'zuo_merch'       => array( 'Merchandise', 'Merchandise item', 'merchandise', true, 'dashicons-cart' ),
		'zuo_timeline'    => array( 'Founder Timeline', 'Timeline entry', 'timeline', false, 'dashicons-backup' ),
		'zuo_testimonial' => array( 'Testimonials', 'Testimonial', 'testimonials', false, 'dashicons-format-quote' ),
	);
}

/**
 * Field schema per post type.
 * type: text|textarea|url|number|select|checkbox|post|media
 */
function zuo_fields(): array {
	$status = array( 'type' => 'select', 'label' => 'Production status', 'choices' => 'status', 'default' => 'pending' );
	$video  = array(
		'video_url'    => array( 'type' => 'url', 'label' => 'Video file URL (MP4/WebM) or upload to Media and paste its URL' ),
		'captions_url' => array( 'type' => 'url', 'label' => 'Captions file URL (WebVTT .vtt)' ),
		'poster'       => array( 'type' => 'media', 'label' => 'Poster image' ),
	);
	return array(
		'zuo_project'     => array_merge(
			array(
				'status'      => $status,
				'environment' => array( 'type' => 'select', 'label' => 'Shown in environment', 'choices' => 'environment' ),
				'summary'     => array( 'type' => 'textarea', 'label' => 'One-paragraph summary' ),
				'problem'     => array( 'type' => 'textarea', 'label' => 'Business problem' ),
				'solution'    => array( 'type' => 'textarea', 'label' => 'Implemented solution' ),
				'stack'       => array( 'type' => 'text', 'label' => 'Technical stack (comma separated)' ),
				'results'     => array( 'type' => 'textarea', 'label' => 'Measurable results (leave blank if none verified)' ),
				'role'        => array( 'type' => 'text', 'label' => 'Founder role' ),
				'external_url'=> array( 'type' => 'url', 'label' => 'Live URL' ),
				'repo_url'    => array( 'type' => 'url', 'label' => 'Public repository URL' ),
				'preview_url' => array( 'type' => 'url', 'label' => 'Embeddable preview URL (shown in floating device; must allow framing)' ),
				'code_sample' => array( 'type' => 'textarea', 'label' => 'Sanitised code sample (never paste secrets)' ),
				'needs_material' => array( 'type' => 'checkbox', 'label' => 'Awaiting founder-supplied material' ),
				'order'       => array( 'type' => 'number', 'label' => 'Display order' ),
			),
			$video
		),
		'zuo_series'      => array_merge(
			array(
				'status'          => $status,
				'genre'           => array( 'type' => 'text', 'label' => 'Genre' ),
				'logline'         => array( 'type' => 'textarea', 'label' => 'Logline' ),
				'visual_direction'=> array( 'type' => 'textarea', 'label' => 'Visual direction' ),
				'ownership'       => array( 'type' => 'text', 'label' => 'Ownership / rights note' ),
				'needs_material'  => array( 'type' => 'checkbox', 'label' => 'Awaiting founder-supplied material' ),
				'order'           => array( 'type' => 'number', 'label' => 'Display order' ),
			),
			$video
		),
		'zuo_episode'     => array_merge(
			array(
				'series_id'      => array( 'type' => 'post', 'label' => 'Series', 'post_type' => 'zuo_series' ),
				'episode_number' => array( 'type' => 'number', 'label' => 'Episode number' ),
				'duration'       => array( 'type' => 'number', 'label' => 'Duration (seconds)' ),
				'status'         => $status,
			),
			$video
		),
		'zuo_case_study'  => array_merge(
			array(
				'status'             => $status,
				'kind'               => array( 'type' => 'select', 'label' => 'Case study type', 'choices' => 'environment' ),
				'series_id'          => array( 'type' => 'post', 'label' => 'Related series', 'post_type' => 'zuo_series' ),
				'overview'           => array( 'type' => 'textarea', 'label' => 'Project overview' ),
				'genre'              => array( 'type' => 'text', 'label' => 'Genre' ),
				'visual_direction'   => array( 'type' => 'textarea', 'label' => 'Visual direction' ),
				'character_design'   => array( 'type' => 'textarea', 'label' => 'Character design' ),
				'consistency_method' => array( 'type' => 'textarea', 'label' => 'Character consistency methodology' ),
				'environment_design' => array( 'type' => 'textarea', 'label' => 'Environment design' ),
				'storyboard'         => array( 'type' => 'textarea', 'label' => 'Storyboard development' ),
				'workflow'           => array( 'type' => 'textarea', 'label' => 'Production workflow' ),
				'production_time'    => array( 'type' => 'text', 'label' => 'Actual production time' ),
				'direct_cost'        => array( 'type' => 'text', 'label' => 'Direct production costs' ),
				'problem'            => array( 'type' => 'textarea', 'label' => 'Business problem (agency case studies)' ),
				'solution'           => array( 'type' => 'textarea', 'label' => 'Implemented solution' ),
				'stack'              => array( 'type' => 'text', 'label' => 'Technical stack' ),
				'results'            => array( 'type' => 'textarea', 'label' => 'Measurable results (verified only)' ),
				'challenges'         => array( 'type' => 'textarea', 'label' => 'Challenges and solutions' ),
				'deliverables'       => array( 'type' => 'textarea', 'label' => 'Final deliverables' ),
				'reference_image'    => array( 'type' => 'media', 'label' => 'Before/after: reference image' ),
				'generated_image'    => array( 'type' => 'media', 'label' => 'Before/after: generated frame' ),
				'final_image'        => array( 'type' => 'media', 'label' => 'Before/after: completed scene' ),
				'needs_material'     => array( 'type' => 'checkbox', 'label' => 'Awaiting founder-supplied material' ),
			),
			$video
		),
		'zuo_venture'     => array(
			'tagline'        => array( 'type' => 'text', 'label' => 'Sector / tagline' ),
			'problem'        => array( 'type' => 'textarea', 'label' => 'Problem addressed' ),
			'customers'      => array( 'type' => 'textarea', 'label' => 'Target customers' ),
			'product'        => array( 'type' => 'textarea', 'label' => 'Product or service' ),
			'dev_status'     => array( 'type' => 'text', 'label' => 'Development status' ),
			'revenue_model'  => array( 'type' => 'textarea', 'label' => 'Revenue model' ),
			'infrastructure' => array( 'type' => 'text', 'label' => 'Technology infrastructure' ),
			'url'            => array( 'type' => 'url', 'label' => 'Website' ),
			'tower_height'   => array( 'type' => 'number', 'label' => '3D building height (1–10)', 'default' => 6 ),
			'tower_color'    => array( 'type' => 'text', 'label' => '3D accent colour (#hex)', 'default' => '#3d8bff' ),
			'needs_material' => array( 'type' => 'checkbox', 'label' => 'Details awaiting founder confirmation' ),
			'order'          => array( 'type' => 'number', 'label' => 'Display order' ),
		),
		'zuo_agent'       => array(
			'category'     => array( 'type' => 'select', 'label' => 'Agent category', 'choices' => 'agent_category' ),
			'reality'      => array( 'type' => 'select', 'label' => 'Reality label', 'choices' => 'reality', 'default' => 'simulated' ),
			'system'       => array( 'type' => 'text', 'label' => 'System it belongs to' ),
			'purpose'      => array( 'type' => 'textarea', 'label' => 'Purpose' ),
			'inputs'       => array( 'type' => 'text', 'label' => 'Inputs' ),
			'outputs'      => array( 'type' => 'text', 'label' => 'Outputs' ),
			'integrations' => array( 'type' => 'text', 'label' => 'Integrations (comma separated)' ),
			'connects_to'  => array( 'type' => 'text', 'label' => 'Connects to (agent slugs, comma separated)' ),
			'case_study_id'=> array( 'type' => 'post', 'label' => 'Associated project', 'post_type' => 'zuo_project' ),
		),
		'zuo_skill'       => array(
			'score'          => array( 'type' => 'number', 'label' => 'Provisional score (0–100)' ),
			'group'          => array( 'type' => 'select', 'label' => 'Category', 'choices' => 'skill_group' ),
			'evidence'       => array( 'type' => 'textarea', 'label' => 'Evidence (what work demonstrates this)' ),
			'evidence_link'  => array( 'type' => 'url', 'label' => 'Evidence link (environment or project URL)' ),
			'order'          => array( 'type' => 'number', 'label' => 'Display order' ),
		),
		'zuo_character'   => array(
			'series_id'          => array( 'type' => 'post', 'label' => 'Series', 'post_type' => 'zuo_series' ),
			'role'               => array( 'type' => 'text', 'label' => 'Role in story' ),
			'consistency_notes'  => array( 'type' => 'textarea', 'label' => 'Consistency notes (reference sheet rules)' ),
			'ownership'          => array( 'type' => 'text', 'label' => 'Ownership note' ),
			'status'             => $status,
		),
		'zuo_merch'       => array(
			'collection'     => array( 'type' => 'text', 'label' => 'Collection / brand' ),
			'status'         => $status,
			'model'          => array( 'type' => 'select', 'label' => '3D model', 'choices' => 'model' ),
			'model_url'      => array( 'type' => 'url', 'label' => 'Custom GLB/glTF URL (optimised, < 3 MB)' ),
			'model_color'    => array( 'type' => 'text', 'label' => 'Model colour (#hex)', 'default' => '#c9ccd3' ),
			'ownership'      => array( 'type' => 'text', 'label' => 'Ownership note' ),
			'shop_url'       => array( 'type' => 'url', 'label' => 'Shop URL' ),
			'order'          => array( 'type' => 'number', 'label' => 'Display order' ),
		),
		'zuo_timeline'    => array(
			'era'         => array( 'type' => 'text', 'label' => 'Chapter label (e.g. Engineering)' ),
			'date_label'  => array( 'type' => 'text', 'label' => 'Date (only if verified)' ),
			'verified'    => array( 'type' => 'checkbox', 'label' => 'Date is verified — show it publicly' ),
			'strand'      => array( 'type' => 'select', 'label' => 'Strand', 'choices' => 'skill_group' ),
			'order'       => array( 'type' => 'number', 'label' => 'Order' ),
		),
		'zuo_testimonial' => array(
			'author'      => array( 'type' => 'text', 'label' => 'Author name' ),
			'author_role' => array( 'type' => 'text', 'label' => 'Author role / company' ),
			'verified'    => array( 'type' => 'checkbox', 'label' => 'Real, and the author gave permission to publish' ),
		),
	);
}

/** Fields of one post type. */
function zuo_fields_for( string $post_type ): array {
	$all = zuo_fields();
	return $all[ $post_type ] ?? array();
}

/**
 * Read a field (meta key is prefixed with `zuo_`).
 *
 * @return mixed
 */
function zuo_field( int $post_id, string $key ) {
	$value = get_post_meta( $post_id, 'zuo_' . $key, true );
	if ( '' === $value || null === $value ) {
		$fields = zuo_fields_for( (string) get_post_type( $post_id ) );
		return $fields[ $key ]['default'] ?? '';
	}
	return $value;
}

/** Register post types, taxonomies and meta. */
function zuo_register_content_model(): void {
	foreach ( zuo_post_types() as $type => $def ) {
		list( $plural, $singular, $slug, $public, $icon ) = $def;
		register_post_type(
			$type,
			array(
				'labels'             => array(
					'name'          => $plural,
					'singular_name' => $singular,
					'add_new_item'  => sprintf( 'Add %s', $singular ),
					'edit_item'     => sprintf( 'Edit %s', $singular ),
					'menu_name'     => $plural,
				),
				'public'             => $public,
				'publicly_queryable' => $public,
				'show_ui'            => true,
				'show_in_menu'       => 'zuo-universe',
				'show_in_rest'       => true,
				'has_archive'        => $public ? $slug : false,
				'rewrite'            => $public ? array( 'slug' => $slug, 'with_front' => false ) : false,
				'menu_icon'          => $icon,
				'supports'           => array( 'title', 'editor', 'excerpt', 'thumbnail', 'revisions', 'page-attributes' ),
				'exclude_from_search'=> ! $public,
			)
		);

		foreach ( zuo_fields_for( $type ) as $key => $field ) {
			$is_num = in_array( $field['type'], array( 'number', 'post', 'media', 'checkbox' ), true );
			register_post_meta(
				$type,
				'zuo_' . $key,
				array(
					'type'              => $is_num ? 'number' : 'string',
					'single'            => true,
					'show_in_rest'      => true,
					'sanitize_callback' => static fn( $v ) => zuo_sanitize_field( $field, $v ),
					'auth_callback'     => static fn() => current_user_can( 'edit_posts' ),
				)
			);
		}
	}

	// Private inquiries store.
	register_post_type(
		'zuo_inquiry',
		array(
			'labels'          => array(
				'name'          => __( 'Inquiries', 'zuo-universe' ),
				'singular_name' => __( 'Inquiry', 'zuo-universe' ),
				'edit_item'     => __( 'Inquiry', 'zuo-universe' ),
			),
			'public'          => false,
			'show_ui'         => true,
			'show_in_menu'    => 'zuo-universe',
			'show_in_rest'    => false,
			'supports'        => array( 'title' ),
			'capability_type' => 'post',
			'capabilities'    => array( 'create_posts' => 'do_not_allow' ),
			'map_meta_cap'    => true,
		)
	);

	$taxonomies = array(
		'zuo_project_category' => array( 'Project categories', 'Project category', 'project-category', true ),
		'zuo_tech'             => array( 'Technology stack', 'Technology', 'technology', false ),
		'zuo_industry'         => array( 'Industries', 'Industry', 'industry', false ),
		'zuo_status'           => array( 'Production status', 'Production status', 'production-status', true ),
		'zuo_discipline'       => array( 'Creative disciplines', 'Creative discipline', 'discipline', true ),
	);
	$content_types = array( 'zuo_project', 'zuo_series', 'zuo_episode', 'zuo_case_study', 'zuo_venture', 'zuo_agent', 'zuo_character', 'zuo_merch' );
	foreach ( $taxonomies as $tax => $def ) {
		register_taxonomy(
			$tax,
			$content_types,
			array(
				'labels'            => array( 'name' => $def[0], 'singular_name' => $def[1] ),
				'hierarchical'      => $def[3],
				'public'            => true,
				'show_in_rest'      => true,
				'show_admin_column' => true,
				'rewrite'           => array( 'slug' => $def[2], 'with_front' => false ),
			)
		);
	}
}
add_action( 'init', 'zuo_register_content_model' );

/**
 * Sanitise one field value according to its schema.
 *
 * @param array $field Schema.
 * @param mixed $value Raw value.
 * @return mixed
 */
function zuo_sanitize_field( array $field, $value ) {
	switch ( $field['type'] ) {
		case 'number':
			return is_numeric( $value ) ? 0 + $value : '';
		case 'post':
		case 'media':
			return absint( $value );
		case 'checkbox':
			return empty( $value ) ? 0 : 1;
		case 'url':
			return esc_url_raw( (string) $value, array( 'http', 'https' ) );
		case 'textarea':
			return sanitize_textarea_field( (string) $value );
		case 'select':
			$choices = zuo_choices( $field['choices'] );
			return array_key_exists( (string) $value, $choices ) ? (string) $value : (string) ( $field['default'] ?? '' );
		default:
			return sanitize_text_field( (string) $value );
	}
}
