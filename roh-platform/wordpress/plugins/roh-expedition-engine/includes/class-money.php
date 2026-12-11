<?php
/**
 * Integer minor-unit money helpers. No floats are ever stored.
 *
 * @package ROH\Engine
 */

namespace ROH\Engine;

defined( 'ABSPATH' ) || defined( 'ROH_PURE_TEST' ) || exit;

final class Money {

	/** ISO-4217 currencies with zero minor digits that ROH may encounter. */
	private const ZERO_DECIMAL = array( 'JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX' );

	public static function decimals( string $currency ): int {
		return in_array( strtoupper( $currency ), self::ZERO_DECIMAL, true ) ? 0 : 2;
	}

	/**
	 * Convert a decimal string/number (e.g. WooCommerce "45.00") to minor units without float drift.
	 */
	public static function to_minor( $amount, string $currency = 'USD' ): int {
		$decimals = self::decimals( $currency );
		$str      = is_string( $amount ) ? trim( $amount ) : sprintf( '%.' . ( $decimals + 4 ) . 'F', (float) $amount );
		if ( '' === $str ) {
			return 0;
		}
		$negative = str_starts_with( $str, '-' );
		$str      = ltrim( $str, '+-' );
		$parts    = explode( '.', $str, 2 );
		$whole    = preg_replace( '/\D/', '', $parts[0] );
		$frac     = isset( $parts[1] ) ? preg_replace( '/\D/', '', $parts[1] ) : '';
		$frac_pad = str_pad( substr( $frac, 0, $decimals ), $decimals, '0' );
		$minor    = (int) ( ( '' === $whole ? '0' : $whole ) . $frac_pad );
		// Round half-up on the next digit.
		if ( strlen( $frac ) > $decimals && (int) $frac[ $decimals ] >= 5 ) {
			++$minor;
		}
		return $negative ? -$minor : $minor;
	}

	public static function format( int $minor, string $currency = 'USD', bool $trim_zero_cents = true ): string {
		$decimals = self::decimals( $currency );
		$symbol   = array(
			'USD' => '$',
			'EUR' => '€',
			'GBP' => '£',
			'JPY' => '¥',
			'CNY' => '¥',
		)[ strtoupper( $currency ) ] ?? strtoupper( $currency ) . ' ';
		$abs      = abs( $minor );
		$div      = 10 ** $decimals;
		$whole    = intdiv( $abs, $div );
		$frac     = $abs % $div;
		$out      = $symbol . number_format( $whole );
		if ( $decimals > 0 && ! ( $trim_zero_cents && 0 === $frac ) ) {
			$out .= '.' . str_pad( (string) $frac, $decimals, '0', STR_PAD_LEFT );
		}
		return ( $minor < 0 ? '-' : '' ) . $out;
	}

	/**
	 * floor( amount * bp / 10000 ) using integer arithmetic only (bp = basis points).
	 */
	public static function apply_bp( int $amount, int $bp ): int {
		return intdiv( $amount * $bp, 10000 ) - ( ( $amount * $bp ) % 10000 < 0 ? 1 : 0 );
	}

	/**
	 * Split $total across $weights with the largest-remainder method so parts sum exactly to $total.
	 *
	 * @param int        $total   Amount to split (may be negative).
	 * @param array<int> $weights Non-negative integer weights keyed by line id.
	 * @return array<int|string,int>
	 */
	public static function prorate( int $total, array $weights ): array {
		$out = array_fill_keys( array_keys( $weights ), 0 );
		$sum = array_sum( array_map( fn( $w ) => max( 0, (int) $w ), $weights ) );
		if ( 0 === $total || empty( $weights ) ) {
			return $out;
		}
		if ( $sum <= 0 ) {
			// Equal split when all weights are zero.
			$weights = array_fill_keys( array_keys( $weights ), 1 );
			$sum     = count( $weights );
		}
		$sign       = $total < 0 ? -1 : 1;
		$abs        = abs( $total );
		$remainders = array();
		$allocated  = 0;
		foreach ( $weights as $key => $w ) {
			$w                  = max( 0, (int) $w );
			$share              = intdiv( $abs * $w, $sum );
			$out[ $key ]        = $share;
			$remainders[ $key ] = ( $abs * $w ) % $sum;
			$allocated         += $share;
		}
		arsort( $remainders, SORT_NUMERIC );
		$left = $abs - $allocated;
		foreach ( array_keys( $remainders ) as $key ) {
			if ( $left <= 0 ) {
				break;
			}
			++$out[ $key ];
			--$left;
		}
		if ( $sign < 0 ) {
			$out = array_map( fn( $v ) => -$v, $out );
		}
		return $out;
	}
}
