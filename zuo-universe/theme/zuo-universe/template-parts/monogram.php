<?php
/**
 * ZUO monogram: a Z drawn through an architectural frame; reused at any size.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
$zuo_size = (int) ( $args['size'] ?? 34 );
?>
<svg class="zuo-monogram" width="<?php echo esc_attr( (string) $zuo_size ); ?>" height="<?php echo esc_attr( (string) $zuo_size ); ?>" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
	<defs>
		<linearGradient id="zuo-ti" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color="#f4f6fa"/><stop offset=".45" stop-color="#8c93a1"/><stop offset=".55" stop-color="#d9dde5"/><stop offset="1" stop-color="#5b6170"/>
		</linearGradient>
	</defs>
	<path d="M32 3 59 18.5v27L32 61 5 45.5v-27Z" fill="none" stroke="url(#zuo-ti)" stroke-width="2"/>
	<path d="M19 21h26L19 43h26" fill="none" stroke="url(#zuo-ti)" stroke-width="4.5" stroke-linejoin="bevel"/>
	<circle cx="32" cy="32" r="2.2" fill="var(--zuo-accent,#3d8bff)"/>
</svg>
