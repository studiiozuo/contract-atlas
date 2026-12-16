#!/usr/bin/env bash
# Local WordPress for development and automated tests (PHP built-in server + SQLite).
# Usage: scripts/dev-wp.sh [setup|serve] ; WP_DIR and PORT may be overridden.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WP_DIR="${WP_DIR:-$ROOT/.wp}"
PORT="${PORT:-8089}"
URL="http://127.0.0.1:$PORT"
WP="php $WP_DIR/wp-cli.phar --allow-root --path=$WP_DIR/wordpress"

setup() {
  mkdir -p "$WP_DIR" && cd "$WP_DIR"
  [ -f wp.zip ] || curl -fsSL -o wp.zip https://downloads.wordpress.org/release/wordpress-latest.zip
  [ -d wordpress ] || unzip -q wp.zip
  [ -f sqlite.zip ] || curl -fsSL -o sqlite.zip https://downloads.wordpress.org/plugin/sqlite-database-integration.latest-stable.zip
  [ -d wordpress/wp-content/plugins/sqlite-database-integration ] || unzip -q sqlite.zip -d wordpress/wp-content/plugins/
  sed "s#{SQLITE_IMPLEMENTATION_FOLDER_PATH}#$WP_DIR/wordpress/wp-content/plugins/sqlite-database-integration#; s#{SQLITE_PLUGIN}#sqlite-database-integration/load.php#" \
    wordpress/wp-content/plugins/sqlite-database-integration/db.copy > wordpress/wp-content/db.php
  [ -f wp-cli.phar ] || curl -fsSL -o wp-cli.phar https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
  if [ ! -f wordpress/wp-config.php ]; then
    $WP config create --dbname=wp --dbuser=wp --dbpass=wp --skip-check
    $WP config set WP_DEBUG true --raw
    $WP config set WP_DEBUG_LOG true --raw
    $WP config set WP_DEBUG_DISPLAY false --raw
  fi
  ln -sfn "$ROOT/theme/zuo-universe" wordpress/wp-content/themes/zuo-universe
  $WP core is-installed 2>/dev/null || $WP core install --url="$URL" --title="Yang Zuo" --admin_user=admin --admin_password="${WP_ADMIN_PASSWORD:-admin-local-only}" --admin_email=admin@example.test --skip-email
  $WP option update siteurl "$URL"
  $WP option update home "$URL"
  $WP config set AUTOMATIC_UPDATER_DISABLED true --raw
  $WP config set WP_HTTP_BLOCK_EXTERNAL true --raw
  $WP rewrite structure '/%postname%/' --hard
  $WP theme activate zuo-universe
  $WP eval 'print_r( zuo_import_seed() );'
  $WP rewrite flush --hard
  cat > "$WP_DIR/router.php" <<'PHP'
<?php
$path = parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH );
$file = __DIR__ . '/wordpress' . $path;
if ( $path !== '/' && file_exists( $file ) && ! is_dir( $file ) ) { return false; }
if ( is_dir( $file ) && file_exists( $file . '/index.php' ) ) { chdir( $file ); require $file . '/index.php'; return; }
chdir( __DIR__ . '/wordpress' );
require __DIR__ . '/wordpress/index.php';
PHP
}

serve() {
  cd "$WP_DIR/wordpress" && exec php -S "127.0.0.1:$PORT" "$WP_DIR/router.php"
}

case "${1:-setup}" in
  setup) setup ;;
  serve) serve ;;
  *) echo "usage: $0 [setup|serve]"; exit 1 ;;
esac
