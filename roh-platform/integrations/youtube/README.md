# YouTube integration

`class-roh-youtube-client.php` — class `ROH\Integrations\YouTube\Client`.

**Status:** no YouTube API key exists; the client has only been syntax-checked
(`php -l`). Fixture mode is the only mode that can work today. No episodes
have been filmed (`data/seed/episodes.json`: all `youtube_video_id` are `null`).

## What it does

- `get_video( $id )` / `get_videos( $ids )` — calls
  `GET https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=…&key=…`
  via `wp_remote_get()`, normalises title, description, channel, publish
  date, best thumbnail and duration, and caches the result in a transient
  (`roh_yt_<md5>`, 12 h default). Max 50 IDs per call. Errors are returned
  as `WP_Error` with the key redacted.
- **Fixture mode** (no key): returns items with `is_fixture: true` and the
  title/label **"PLACEHOLDER — no YouTube API key configured; not a real
  video"**. Templates must show that label and must not render an embed for
  fixtures.
- `embed_url( $id )` / `embed_html( $id, $title )` — privacy-enhanced embed
  on `https://www.youtube-nocookie.com/embed/<id>` with `loading="lazy"`.
  Mention YouTube embeds in the privacy policy; consider a click-to-load
  facade if you need consent before any third-party request.

## Configuration

```php
// wp-config.php (preferred)
define( 'ROH_YOUTUBE_API_KEY', 'your-key' );
```

or option `roh_youtube_api_key`. Create the key in Google Cloud Console →
enable **YouTube Data API v3** → Credentials → API key → restrict to that API
(and server IP). Quota: `videos.list` costs 1 unit per call; caching keeps
usage negligible.

## Usage

```php
require_once '/path/to/integrations/youtube/class-roh-youtube-client.php';
$yt    = new \ROH\Integrations\YouTube\Client();
$video = $yt->get_video( $episode['youtube_video_id'] );
if ( ! is_wp_error( $video ) && ! $video['is_fixture'] ) {
	echo \ROH\Integrations\YouTube\Client::embed_html( $video['id'], $video['title'] );
}
```

The engine/theme decide where to load it; this file is intentionally
standalone so another component can `require` it.

AI-generated trailers uploaded to YouTube must carry
"AI-generated concept — not documentary footage" in title/description and
YouTube's altered/synthetic content disclosure.
