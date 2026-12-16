<?php
if (!defined('ABSPATH')) {
    exit;
}
nocache_headers();
$pixelspun_ok = is_user_logged_in() && current_user_can(PIXELSPUN_CAP);
$base = plugin_dir_url(__FILE__);
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#08080c">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="robots" content="noindex,nofollow">
<title>PixelSpun Music Video Command Center</title>
<link rel="stylesheet" href="<?php echo esc_url($base . 'assets/app.css?v=' . PIXELSPUN_VERSION); ?>">
</head>
<body class="ps-body">
<?php if (!$pixelspun_ok) : ?>
  <main class="ps-locked">
    <div class="ps-brand"><span class="ps-logo"></span><div><b>PIXELSPUN</b><small>MUSIC VIDEO COMMAND CENTER</small></div></div>
    <p>Sign in with an account that has the Command Center permission.</p>
    <a class="ps-btn ps-btn-primary" href="<?php echo esc_url(wp_login_url(get_permalink())); ?>">Sign in</a>
  </main>
<?php else : ?>
  <div id="pixelspun-app"></div>
  <script>
    window.PIXELSPUN = <?php echo wp_json_encode(array(
        'rest' => esc_url_raw(rest_url('pixelspun/v1/')),
        'nonce' => wp_create_nonce('wp_rest'),
        'user' => wp_get_current_user()->display_name,
        'version' => PIXELSPUN_VERSION,
    )); ?>;
  </script>
  <script src="<?php echo esc_url($base . 'assets/app.js?v=' . PIXELSPUN_VERSION); ?>"></script>
<?php endif; ?>
</body>
</html>
