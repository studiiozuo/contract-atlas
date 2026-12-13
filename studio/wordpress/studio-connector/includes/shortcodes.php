<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function studio_money( $n ) {
	return '$' . number_format_i18n( (float) $n, ( floor( (float) $n ) == (float) $n ) ? 0 : 2 );
}

function studio_checkout_url( $product_id ) {
	if ( ! $product_id || ! function_exists( 'wc_get_checkout_url' ) ) {
		return '';
	}
	return add_query_arg( 'add-to-cart', absint( $product_id ), wc_get_checkout_url() );
}

function studio_unavailable() {
	return '<p class="studio-note">' . esc_html__( 'Pricing is loading — please refresh in a moment or contact us.', 'studio-connector' ) . '</p>';
}

/** [studio_packages highlight="growth"] */
add_shortcode( 'studio_packages', function ( $atts ) {
	$atts    = shortcode_atts( array( 'highlight' => 'growth' ), $atts );
	$catalog = Studio_API::catalog();
	if ( ! $catalog ) {
		return studio_unavailable();
	}
	wp_enqueue_style( 'studio-connector' );
	ob_start();
	echo '<div class="studio-packages">';
	foreach ( $catalog['packages'] as $p ) {
		$featured = $p['id'] === $atts['highlight'];
		$unit     = 'monthly' === $p['billing'] ? '/month' : '';
		$url      = studio_checkout_url( $p['woo_product_id'] ?? 0 );
		echo '<div class="studio-package' . ( $featured ? ' is-featured' : '' ) . '">';
		if ( $featured ) {
			echo '<span class="studio-tag">' . esc_html__( 'Most popular', 'studio-connector' ) . '</span>';
		}
		echo '<h3>' . esc_html( $p['name'] ) . '</h3>';
		echo '<p class="studio-price">' . esc_html( studio_money( $p['price_usd'] ) ) . '<span>' . esc_html( $unit ) . '</span></p>';
		echo '<ul>';
		foreach ( $p['deliverables'] as $d ) {
			echo '<li>' . esc_html( $d ) . '</li>';
		}
		echo '</ul>';
		echo '<p class="studio-meta">' . esc_html( sprintf( __( 'Typical delivery: about %d days', 'studio-connector' ), (int) $p['turnaround_days'] ) ) . '</p>';
		if ( $url ) {
			echo '<a class="studio-btn" href="' . esc_url( $url ) . '">' . esc_html__( 'Get Your Business Animated', 'studio-connector' ) . '</a>';
		} else {
			echo '<a class="studio-btn is-secondary" href="#request-concept">' . esc_html__( 'Request a Free Creative Concept', 'studio-connector' ) . '</a>';
		}
		echo '</div>';
	}
	echo '</div>';
	return ob_get_clean();
} );

/** [studio_compare] */
add_shortcode( 'studio_compare', function () {
	$catalog = Studio_API::catalog();
	if ( ! $catalog ) {
		return studio_unavailable();
	}
	wp_enqueue_style( 'studio-connector' );
	$pk   = $catalog['packages'];
	$rows = array(
		__( 'Price', 'studio-connector' )     => function ( $p ) { return studio_money( $p['price_usd'] ) . ( 'monthly' === $p['billing'] ? '/mo' : '' ); },
		__( 'Length', 'studio-connector' )    => function ( $p ) { return 'monthly' === $p['billing'] ? __( '4 × 15s + 2 × 30s', 'studio-connector' ) : $p['duration_seconds'] . 's'; },
		__( 'Revisions', 'studio-connector' ) => function ( $p ) { return (string) $p['revisions']; },
		__( 'Formats', 'studio-connector' )   => function ( $p ) { return implode( ', ', $p['formats'] ); },
		__( 'Delivery', 'studio-connector' )  => function ( $p ) { return sprintf( __( '~%d days', 'studio-connector' ), $p['turnaround_days'] ); },
	);
	$out = '<div class="studio-compare-wrap"><table class="studio-compare"><thead><tr><th></th>';
	foreach ( $pk as $p ) {
		$out .= '<th>' . esc_html( $p['name'] ) . '</th>';
	}
	$out .= '</tr></thead><tbody>';
	foreach ( $rows as $label => $fn ) {
		$out .= '<tr><th scope="row">' . esc_html( $label ) . '</th>';
		foreach ( $pk as $p ) {
			$out .= '<td>' . esc_html( $fn( $p ) ) . '</td>';
		}
		$out .= '</tr>';
	}
	$out .= '<tr><th scope="row">' . esc_html__( 'Includes', 'studio-connector' ) . '</th>';
	foreach ( $pk as $p ) {
		$out .= '<td><ul>' . implode( '', array_map( function ( $d ) { return '<li>' . esc_html( $d ) . '</li>'; }, $p['deliverables'] ) ) . '</ul></td>';
	}
	$out .= '</tr></tbody></table></div>';
	return $out;
} );

/** [studio_upgrades] */
add_shortcode( 'studio_upgrades', function () {
	$catalog = Studio_API::catalog();
	if ( ! $catalog ) {
		return studio_unavailable();
	}
	wp_enqueue_style( 'studio-connector' );
	$out = '<ul class="studio-upgrades">';
	foreach ( $catalog['upgrades'] as $u ) {
		$out .= '<li><strong>' . esc_html( $u['name'] ) . '</strong> — ' . esc_html( studio_money( $u['price_usd'] ) . ' ' . $u['unit'] )
			. '<br><span>' . esc_html( $u['description'] ) . '</span></li>';
	}
	return $out . '</ul>';
} );

/** [studio_concept_request industry=""] — posts server-side; the plugin key never reaches the browser. */
add_shortcode( 'studio_concept_request', function ( $atts ) {
	$atts = shortcode_atts( array( 'industry' => '' ), $atts );
	wp_enqueue_style( 'studio-connector' );
	$notice = '';
	$sent   = false;

	if ( 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) && isset( $_POST['studio_concept_nonce'] ) ) {
		if ( ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['studio_concept_nonce'] ) ), 'studio_concept' ) ) {
			$notice = __( 'Your session expired — please submit the form again.', 'studio-connector' );
		} else {
			$f      = wp_unslash( $_POST );
			$fields = array(
				'name'          => sanitize_text_field( $f['studio_name'] ?? '' ),
				'email'         => sanitize_email( $f['studio_email'] ?? '' ),
				'business_name' => sanitize_text_field( $f['studio_business'] ?? '' ),
				'website'       => esc_url_raw( $f['studio_website'] ?? '' ),
				'phone'         => sanitize_text_field( $f['studio_phone'] ?? '' ),
				'industry'      => sanitize_key( $f['studio_industry'] ?? '' ),
				'city'          => sanitize_text_field( $f['studio_city'] ?? '' ),
				'message'       => sanitize_textarea_field( $f['studio_message'] ?? '' ),
				'consent'       => ! empty( $f['studio_consent'] ),
				'company_fax'   => sanitize_text_field( $f['studio_fax'] ?? '' ),
			);
			$result = Studio_API::concept_request( $fields );
			if ( true === $result ) {
				$sent = true;
			} else {
				$notice = $result->get_error_message();
			}
		}
	}
	if ( $sent ) {
		return '<div class="studio-form-success" id="request-concept"><h3>' . esc_html__( 'Thank you — request received.', 'studio-connector' ) . '</h3><p>'
			. esc_html__( 'We’ll review your business and reply by email with a custom concept idea. No obligation.', 'studio-connector' ) . '</p></div>';
	}
	$catalog    = Studio_API::catalog();
	$industries = $catalog['industries'] ?? array();
	$privacy    = get_option( 'studio_privacy_url' ) ?: get_privacy_policy_url();
	ob_start();
	?>
	<form class="studio-form" id="request-concept" method="post" action="#request-concept">
		<?php wp_nonce_field( 'studio_concept', 'studio_concept_nonce' ); ?>
		<?php if ( $notice ) : ?><p class="studio-form-error"><?php echo esc_html( $notice ); ?></p><?php endif; ?>
		<div class="studio-grid">
			<p><label><?php esc_html_e( 'Your name', 'studio-connector' ); ?><input name="studio_name" required maxlength="120" autocomplete="name"></label></p>
			<p><label><?php esc_html_e( 'Email', 'studio-connector' ); ?><input name="studio_email" type="email" required autocomplete="email"></label></p>
			<p><label><?php esc_html_e( 'Business name', 'studio-connector' ); ?><input name="studio_business" required maxlength="200" autocomplete="organization"></label></p>
			<p><label><?php esc_html_e( 'Website (optional)', 'studio-connector' ); ?><input name="studio_website" type="url" placeholder="https://"></label></p>
			<p><label><?php esc_html_e( 'Industry', 'studio-connector' ); ?><select name="studio_industry">
				<option value=""><?php esc_html_e( 'Choose…', 'studio-connector' ); ?></option>
				<?php foreach ( $industries as $k => $label ) : ?>
					<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $atts['industry'], $k ); ?>><?php echo esc_html( $label ); ?></option>
				<?php endforeach; ?>
			</select></label></p>
			<p><label><?php esc_html_e( 'City', 'studio-connector' ); ?><input name="studio_city" maxlength="120"></label></p>
		</div>
		<p><label><?php esc_html_e( 'What would you like to promote?', 'studio-connector' ); ?><textarea name="studio_message" rows="4" maxlength="4000"></textarea></label></p>
		<p class="studio-hp" aria-hidden="true"><label>Fax<input name="studio_fax" tabindex="-1" autocomplete="off"></label></p>
		<p class="studio-check"><label><input type="checkbox" name="studio_consent" value="1" required>
			<?php
			printf(
				/* translators: %s privacy policy link */
				esc_html__( 'I agree to be contacted about my request. See our %s.', 'studio-connector' ),
				'<a href="' . esc_url( $privacy ) . '">' . esc_html__( 'privacy policy', 'studio-connector' ) . '</a>'
			);
			?>
		</label></p>
		<p><button class="studio-btn" type="submit"><?php esc_html_e( 'Request a Free Creative Concept', 'studio-connector' ); ?></button></p>
	</form>
	<?php
	return ob_get_clean();
} );

/** [studio_project_tracker] — customers paste the project code from their portal link. */
add_shortcode( 'studio_project_tracker', function () {
	wp_enqueue_style( 'studio-connector' );
	$token = isset( $_GET['project'] ) ? sanitize_text_field( wp_unslash( $_GET['project'] ) ) : '';
	$out   = '<form class="studio-form" method="get"><p><label>' . esc_html__( 'Project code (from your project link)', 'studio-connector' )
		. '<input name="project" value="' . esc_attr( $token ) . '" required></label></p><p><button class="studio-btn">'
		. esc_html__( 'Check status', 'studio-connector' ) . '</button></p></form>';
	if ( ! $token ) {
		return $out;
	}
	$s = Studio_API::project_status( $token );
	if ( ! $s ) {
		return $out . '<p class="studio-form-error">' . esc_html__( 'We couldn’t find that project. Check the code in your project email.', 'studio-connector' ) . '</p>';
	}
	$ids = wp_list_pluck( $s['stages'], 'id' );
	$now = array_search( $s['stage'], $ids, true );
	$out .= '<h3>' . esc_html( $s['title'] ) . '</h3><ol class="studio-steps">';
	foreach ( $s['stages'] as $i => $st ) {
		$cls  = $i < $now ? 'done' : ( $i === $now ? 'now' : '' );
		$out .= '<li class="' . esc_attr( $cls ) . '">' . esc_html( $st['label'] ) . '</li>';
	}
	$portal = Studio_API::base() . '/portal/' . rawurlencode( $token );
	return $out . '</ol><p><a class="studio-btn" href="' . esc_url( $portal ) . '">' . esc_html__( 'Open your project portal', 'studio-connector' ) . '</a></p>';
} );
