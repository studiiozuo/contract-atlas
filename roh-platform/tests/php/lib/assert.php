<?php
/**
 * Minimal assertion helper (PHPUnit could not be installed: GitHub dist downloads are blocked).
 * Usage: roh_test('name', function () { roh_assert_same(1, 1); }); roh_test_summary();
 */
if ( ! function_exists( 'roh_test' ) ) {
	$GLOBALS['roh_tests'] = array( 'pass' => 0, 'fail' => 0, 'failures' => array() );

	class ROH_Assertion_Failed extends Exception {}

	function roh_test( string $name, callable $fn ): void {
		try {
			$fn();
			$GLOBALS['roh_tests']['pass']++;
			echo "  ✓ {$name}\n";
		} catch ( Throwable $e ) {
			$GLOBALS['roh_tests']['fail']++;
			$GLOBALS['roh_tests']['failures'][] = $name;
			echo "  ✗ {$name}\n      " . get_class( $e ) . ': ' . $e->getMessage() . "\n";
			if ( ! $e instanceof ROH_Assertion_Failed ) {
				echo '      at ' . $e->getFile() . ':' . $e->getLine() . "\n";
			}
		}
	}

	function roh_assert( $cond, string $msg = 'assertion failed' ): void {
		if ( ! $cond ) {
			throw new ROH_Assertion_Failed( $msg );
		}
	}

	function roh_assert_same( $expected, $actual, string $msg = '' ): void {
		if ( $expected !== $actual ) {
			throw new ROH_Assertion_Failed( trim( $msg . ' expected ' . var_export( $expected, true ) . ', got ' . var_export( $actual, true ) ) );
		}
	}

	function roh_assert_throws( callable $fn, string $class = 'Throwable', string $msg = '' ): void {
		try {
			$fn();
		} catch ( Throwable $e ) {
			if ( $e instanceof $class ) {
				return;
			}
			throw new ROH_Assertion_Failed( "expected {$class}, got " . get_class( $e ) . ' ' . $msg );
		}
		throw new ROH_Assertion_Failed( "expected {$class} to be thrown {$msg}" );
	}

	function roh_test_summary(): void {
		$t = $GLOBALS['roh_tests'];
		echo "\n{$t['pass']} passed, {$t['fail']} failed\n";
		if ( $t['fail'] > 0 ) {
			exit( 1 );
		}
	}
}
