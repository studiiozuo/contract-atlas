# Security checklist

Status key: ✅ implemented and tested · 🔧 implemented, verify on your host · ☐ operator action

## Secrets and data exposure
- ✅ No credentials, API keys or internal hostnames in the theme or seed. `zuo_services.validation` scans
  content for key/token/private-key/password patterns and fails packaging on a match (pytest covers it).
- ✅ The public payload (`#zuo-data`, `/wp-json/zuo/v1/universe`) contains only published public content.
  Inquiries are a private post type (`public => false`, not in REST, not in the sitemap).
- ✅ `/wp-json/wp/v2/users` is removed for visitors (e2e test), and the users sitemap is disabled.
- ✅ Agent/system diagrams use generic service names ("Job queue", "Records database").
- ✅ The Python service stores no IPs or identifiers: hour-precision timestamps and a salted, truncated
  hash used only in memory for rate limiting (tested).
- ☐ Keep `.env` out of version control (`.env.example` only), and set `ZUO_API_TOKEN` / `ZUO_HASH_SALT`
  to long random values.

## Forms (THE NEXT BUILD and agency inquiry)
- ✅ Every field is server-side validated and sanitised; length limits; e-mail validation; pathway and budget allow-lists.
- ✅ Anti-spam: honeypot field, HMAC-signed time token (rejects submissions under 3 s or over 24 h),
  5 submissions per hour per salted client hash, and a link-count spam flag (tested).
- ✅ Works without JavaScript (admin-post + nonce-free signed token, so cached pages keep working) and
  with JavaScript (REST: 201 / 422 / 429 responses).
- ✅ Notifications go **only** to admin-configured recipients; the visitor's address is used as Reply-To only.
- ✅ Consent checkbox required; WordPress privacy exporter and eraser registered; retention cron deletes
  inquiries after the configured number of days (default 365).
- ☐ Configure SMTP with SPF/DKIM so notifications are not spoofable or dropped.

## WordPress hardening
- ✅ Capability checks on all admin screens (`manage_options` for settings, `edit_posts` for content);
  nonces on meta boxes and settings; all output escaped (`esc_html`, `esc_attr`, `esc_url`, `wp_kses_post`).
- ✅ Headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `X-Frame-Options: SAMEORIGIN`, restrictive `Permissions-Policy` (tested).
- ✅ The command center is a client-side simulation on sample data: no paid APIs or external calls.
- ✅ No external requests from visitors' browsers: fonts, models and scripts are self-hosted; no CDN decoders.
- 🔧 Add a Content-Security-Policy at the server or CDN. Suggested starting point:
  `default-src 'self'; img-src 'self' data: blob:; media-src 'self' https:; connect-src 'self' <python-api-origin>; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-ancestors 'self'`
  (`unsafe-inline` covers WordPress's inline scripts; tighten with nonces if your stack supports it).
- ☐ HTTPS everywhere and HSTS at the host.
- ☐ Keep WordPress core and any plugins updated; limit administrator accounts; enable 2FA.
- ☐ Automatic backups (database + uploads).

## Python service
- ✅ Private endpoint requires `Authorization: Bearer` with a constant-time comparison; disabled (503)
  when no token is configured (tested).
- ✅ CORS restricted to `ZUO_ALLOWED_ORIGINS`; no credentials (tested).
- ✅ Body size limit (2 KB), strict schema, environment allow-list, sliding-window rate limit (429).
- ☐ Run behind HTTPS and a reverse proxy; use a shared rate limiter for multi-worker deployments.

## Supply chain
- ✅ Exact version pins and lockfile; the licence register lists every shipped dependency.
- ☐ Run `npm audit` and `pip-audit` before each release.

## Accessibility review
Automated: axe-core WCAG 2.2 A/AA scan of all 12 key pages passes with no serious or critical violations
(`npm run e2e`). Text colour pairs were measured (body text ≥ 6.4:1, accent ≥ 5.6:1).
Manual checks to repeat before launch:
- ☐ Keyboard only: skip link, header, Nexus portals, calculator, filters, form, player, Esc closes panels.
- ☐ Screen reader pass (VoiceOver + NVDA) over home, the lab and the Next Build.
- ☐ 200% zoom and 320 px width reflow.
- ✅ `prefers-reduced-motion`: no intro, no parallax or auto-rotation (tested); visitors can also turn
  motion off themselves.
- ✅ 3D can be turned off, with a static fallback; every scene has a text equivalent in the page.
