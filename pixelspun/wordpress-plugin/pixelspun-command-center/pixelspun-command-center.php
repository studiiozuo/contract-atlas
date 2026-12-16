<?php
/**
 * Plugin Name: PixelSpun Music Video Command Center
 * Description: Mobile-first command interface for the PixelSpun AI music video factory. Renders on any page containing [pixelspun_command_center]; talks to the PixelSpun FastAPI worker server-side so the API token never reaches the browser.
 * Version: 1.0.0
 * Author: PixelSpun
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
    exit;
}

define('PIXELSPUN_VERSION', '1.0.0');
define('PIXELSPUN_CAP', 'pixelspun_operate');

register_activation_hook(__FILE__, function () {
    $role = get_role('administrator');
    if ($role) {
        $role->add_cap(PIXELSPUN_CAP);
    }
});

/* ------------------------------------------------------------------ settings */
add_action('admin_menu', function () {
    add_options_page('PixelSpun Command Center', 'PixelSpun', 'manage_options', 'pixelspun', 'pixelspun_settings_page');
});

add_action('admin_init', function () {
    register_setting('pixelspun', 'pixelspun_backend_url', array('sanitize_callback' => 'esc_url_raw'));
    register_setting('pixelspun', 'pixelspun_api_token', array('sanitize_callback' => 'pixelspun_sanitize_token'));
});

function pixelspun_sanitize_token($v)
{
    $v = trim((string) $v);
    // Keep the stored token when the masked field is submitted unchanged.
    return ($v === '' || $v === '********') ? get_option('pixelspun_api_token', '') : $v;
}

function pixelspun_backend()
{
    $url = getenv('PIXELSPUN_BACKEND_URL') ?: get_option('pixelspun_backend_url', '');
    return rtrim((string) $url, '/');
}

function pixelspun_token()
{
    return getenv('PIXELSPUN_API_TOKEN') ?: (defined('PIXELSPUN_API_TOKEN') ? PIXELSPUN_API_TOKEN : get_option('pixelspun_api_token', ''));
}

function pixelspun_settings_page()
{
    $health = null;
    if (pixelspun_backend()) {
        $r = wp_remote_get(pixelspun_backend() . '/health', array('timeout' => 8));
        $health = is_wp_error($r) ? $r->get_error_message() : wp_remote_retrieve_body($r);
    }
    ?>
    <div class="wrap">
        <h1>PixelSpun Music Video Command Center</h1>
        <form method="post" action="options.php">
            <?php settings_fields('pixelspun'); ?>
            <table class="form-table">
                <tr><th>Worker backend URL</th><td><input class="regular-text" name="pixelspun_backend_url" value="<?php echo esc_attr(get_option('pixelspun_backend_url')); ?>" placeholder="https://worker.example.com"></td></tr>
                <tr><th>API token</th><td><input class="regular-text" type="password" name="pixelspun_api_token" value="<?php echo get_option('pixelspun_api_token') ? '********' : ''; ?>" autocomplete="off">
                    <p class="description">Stored server-side only. Can also be set with the PIXELSPUN_API_TOKEN constant in wp-config.php.</p></td></tr>
            </table>
            <?php submit_button(); ?>
        </form>
        <p><strong>Backend health:</strong> <code><?php echo esc_html($health === null ? 'not configured' : $health); ?></code></p>
        <p>Add the shortcode <code>[pixelspun_command_center]</code> to a private page. Only users with the <code><?php echo PIXELSPUN_CAP; ?></code> capability (administrators) can open it.</p>
    </div>
    <?php
}

/* ------------------------------------------------------------------ REST proxy */
function pixelspun_can()
{
    return current_user_can(PIXELSPUN_CAP);
}

add_action('rest_api_init', function () {
    register_rest_route('pixelspun/v1', '/api/(?P<path>[a-z0-9_\-/]+)', array(
        'methods' => array('GET', 'POST', 'PATCH', 'PUT'),
        'callback' => 'pixelspun_proxy',
        'permission_callback' => 'pixelspun_can',
    ));
    register_rest_route('pixelspun/v1', '/wp-publish/(?P<pid>\d+)', array(
        'methods' => 'POST',
        'callback' => 'pixelspun_wp_publish',
        'permission_callback' => 'pixelspun_can',
    ));
});

/** Paths the dashboard may reach on the worker. Anything else is refused. */
function pixelspun_path_allowed($path)
{
    return (bool) preg_match('#^(meta|songs|albums(/\d+)?|projects(/\d+(/(generate|pause|resume|cancel|retry|rerender|treatment|reorder|approve|publish|package))?)?|projects/draft|scenes/\d+(/(regenerate|replace))?|approve|library|accounts(/[a-z_]+)?|publishing(/\d+(/(retry))?)?|providers(/[a-z_]+(/status)?)?|emergency-stop|settings|stream-url)$#', $path);
}

function pixelspun_proxy(WP_REST_Request $req)
{
    $path = trim($req['path'], '/');
    if (!pixelspun_path_allowed($path)) {
        return new WP_Error('pixelspun_forbidden', 'Path not allowed', array('status' => 403));
    }
    $base = pixelspun_backend();
    $token = pixelspun_token();
    if (!$base || !$token) {
        return new WP_Error('pixelspun_unconfigured', 'Set the worker URL and API token in Settings → PixelSpun', array('status' => 500));
    }
    $url = $base . '/api/' . $path;
    $query = $req->get_query_params();
    unset($query['_wpnonce'], $query['rest_route']);
    if ($query) {
        $url .= '?' . http_build_query($query);
    }
    $method = $req->get_method();
    $files = $req->get_file_params();

    if ($files) {
        // multipart upload — stream files to the worker with cURL
        $fields = array();
        foreach ($req->get_body_params() as $k => $v) {
            $fields[$k] = is_array($v) ? wp_json_encode($v) : $v;
        }
        foreach ($files as $field => $f) {
            if (is_array($f['name'])) {
                foreach ($f['name'] as $i => $name) {
                    if ($f['error'][$i] === UPLOAD_ERR_OK) {
                        $fields[$field . '[' . $i . ']'] = new CURLFile($f['tmp_name'][$i], $f['type'][$i], $name);
                    }
                }
            } elseif ($f['error'] === UPLOAD_ERR_OK) {
                $fields[$field] = new CURLFile($f['tmp_name'], $f['type'], $f['name']);
            } else {
                return new WP_Error('pixelspun_upload', 'Upload failed (code ' . intval($f['error']) . '). Check upload_max_filesize / post_max_size.', array('status' => 400));
            }
        }
        $ch = curl_init($url);
        curl_setopt_array($ch, array(
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $fields,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 900,
            CURLOPT_HTTPHEADER => array('Authorization: Bearer ' . $token),
        ));
        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($body === false) {
            return new WP_Error('pixelspun_backend', 'Worker unreachable: ' . $err, array('status' => 502));
        }
        return new WP_REST_Response(json_decode($body, true), $code ?: 502);
    }

    $args = array(
        'method' => $method,
        'timeout' => 120,
        'headers' => array('Authorization' => 'Bearer ' . $token, 'Content-Type' => 'application/json'),
    );
    if ($method !== 'GET') {
        $json = $req->get_json_params();
        $args['body'] = wp_json_encode($json === null ? new stdClass() : $json);
    }
    $r = wp_remote_request($url, $args);
    if (is_wp_error($r)) {
        return new WP_Error('pixelspun_backend', 'Worker unreachable: ' . $r->get_error_message(), array('status' => 502));
    }
    return new WP_REST_Response(json_decode(wp_remote_retrieve_body($r), true), wp_remote_retrieve_response_code($r));
}

/** Publish to this site's media library: the worker hands out a signed source URL, WordPress sideloads it. */
/**
 * Stream a signed media file from the configured worker into a temp file.
 * download_url() refuses private/loopback hosts, which breaks workers on a LAN,
 * Tailscale or the same box; we only ever fetch from the admin-configured backend.
 */
function pixelspun_fetch_from_backend($url)
{
    $base = pixelspun_backend();
    if (strpos($url, $base . '/media/') !== 0) {
        return new WP_Error('pixelspun_url', 'Media URL is not on the configured PixelSpun worker');
    }
    $tmp = wp_tempnam('pixelspun.mp4');
    $r = wp_remote_get($url, array('timeout' => 900, 'stream' => true, 'filename' => $tmp, 'reject_unsafe_urls' => false));
    if (is_wp_error($r)) {
        @unlink($tmp);
        return $r;
    }
    if (wp_remote_retrieve_response_code($r) !== 200) {
        @unlink($tmp);
        return new WP_Error('pixelspun_download', 'Worker returned HTTP ' . wp_remote_retrieve_response_code($r));
    }
    return $tmp;
}

function pixelspun_wp_publish(WP_REST_Request $req)
{
    $pid = intval($req['pid']);
    $r = wp_remote_post(pixelspun_backend() . '/api/projects/' . $pid . '/publish', array(
        'timeout' => 60,
        'headers' => array('Authorization' => 'Bearer ' . pixelspun_token(), 'Content-Type' => 'application/json'),
        'body' => wp_json_encode(array('platforms' => array('wordpress'))),
    ));
    if (is_wp_error($r)) {
        return new WP_Error('pixelspun_backend', $r->get_error_message(), array('status' => 502));
    }
    $code = wp_remote_retrieve_response_code($r);
    $data = json_decode(wp_remote_retrieve_body($r), true);
    if ($code !== 200) {
        return new WP_REST_Response($data, $code);
    }
    if (empty($data['wordpress_source'])) {
        return new WP_REST_Response(array('message' => 'Already published or not queued', 'jobs' => $data['jobs']), 200);
    }
    $src = $data['wordpress_source'];
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';
    $tmp = pixelspun_fetch_from_backend($src['url']);
    $complete = function ($payload) use ($src) {
        wp_remote_post(pixelspun_backend() . '/api/publishing/' . intval($src['job_id']) . '/complete', array(
            'timeout' => 30,
            'headers' => array('Authorization' => 'Bearer ' . pixelspun_token(), 'Content-Type' => 'application/json'),
            'body' => wp_json_encode($payload),
        ));
    };
    if (is_wp_error($tmp)) {
        $complete(array('error' => 'download failed: ' . $tmp->get_error_message()));
        return new WP_Error('pixelspun_download', $tmp->get_error_message(), array('status' => 502));
    }
    $title = sanitize_text_field($req->get_param('title') ?: 'PixelSpun music video ' . $pid);
    $file = array('name' => sanitize_file_name($title) . '.mp4', 'tmp_name' => $tmp);
    $att = media_handle_sideload($file, 0, $title);
    if (is_wp_error($att)) {
        @unlink($tmp);
        $complete(array('error' => $att->get_error_message()));
        return new WP_Error('pixelspun_sideload', $att->get_error_message(), array('status' => 500));
    }
    $url = wp_get_attachment_url($att);
    $complete(array('url' => $url));
    return new WP_REST_Response(array('attachment_id' => $att, 'url' => $url), 200);
}

/* ------------------------------------------------------------------ front-end app */
add_shortcode('pixelspun_command_center', function () {
    return '<div id="pixelspun-app"></div>';
});

/** Pages with the shortcode render as a standalone full-screen app (no theme chrome). */
add_filter('template_include', function ($template) {
    if (is_singular() && has_shortcode((string) get_post_field('post_content', get_queried_object_id()), 'pixelspun_command_center')) {
        return __DIR__ . '/app-template.php';
    }
    return $template;
});
