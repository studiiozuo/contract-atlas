<?php
/**
 * Pre-launch holding page. Shown by the core plugin to anyone without
 * preview access until the founder approves the launch.
 *
 * @package BathtubCEOs
 */

defined( 'ABSPATH' ) || exit;
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#FFF8F1">
<title><?php echo esc_html( get_bloginfo( 'name' ) ); ?> — <?php esc_html_e( 'Coming soon', 'bathtub-ceos' ); ?></title>
<link rel="icon" href="<?php echo esc_url( BC_THEME_URI ); ?>/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="<?php echo esc_url( BC_THEME_URI . '/assets/app.css?ver=' . BC_THEME_VERSION ); ?>">
</head>
<body class="min-h-dvh grid place-items-center p-6 text-center">
<main>
	<img src="<?php echo esc_url( BC_THEME_URI ); ?>/favicon.svg" width="96" height="96" alt="" class="mx-auto mb-8">
	<p class="kicker mb-4 justify-center"><?php esc_html_e( 'Drop 001 · in development', 'bathtub-ceos' ); ?></p>
	<h1 class="display display-lg"><?php esc_html_e( 'Run empires', 'bathtub-ceos' ); ?> <span class="text-pop"><?php esc_html_e( 'from anywhere.', 'bathtub-ceos' ); ?></span></h1>
	<p class="mt-6 text-lg text-soft max-w-md mx-auto"><?php esc_html_e( 'BATHTUB CEOs is getting dressed. The store opens once the first drop is approved.', 'bathtub-ceos' ); ?></p>
</main>
</body>
</html>
