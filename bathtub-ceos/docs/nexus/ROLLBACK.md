# Executive Nexus — backup, staging and rollback

## What is live on bathtubceos.com (before Nexus)
- Theme `bathtub-ceos` 0.3.1, plugin `bathtub-ceos-core` 0.3.3, WooCommerce 11.4.1.
- Built from commit `1ee0f8a` on branch `claude/nifty-allen-7oxacz`.
- Content (18 draft products, pages, policy drafts, settings) lives in the WordPress database. Nexus changes
  only theme/plugin code and static assets; it does not touch products, prices, episodes or unlock rules.

## Backups
- WordPress.com Personal runs automatic background backups. Viewing/restoring them is not self-serve on this
  plan: WordPress.com support can restore on request.
- Code backup: git history. The exact deployed zips can be rebuilt from `1ee0f8a` (see below).

## Staging
- Personal plan has no WordPress.com staging sites. Staging = the local preview (`npm run build`,
  `node scripts/serve.mjs 4173`) and the private Claude artifact "BATHTUB CEOs — Drop 001 preview".
- Nothing is uploaded to bathtubceos.com until the founder approves the staged version.

## Rollback (≈5 minutes)
1. `git checkout 1ee0f8a -- bathtub-ceos/wordpress bathtub-ceos/src bathtub-ceos/preview`
2. `cd bathtub-ceos && npm run build && npm run package:wp`
3. Upload `dist/bathtub-ceos-theme.zip` (overwrite) and `dist/bathtub-ceos-core.zip` (overwrite) through the
   WordPress MCP (`wpcom-theme-upload` / `wpcom-plugin-upload`) or wp-admin → Appearance → Themes → Add new → Upload.
4. Purge the edge cache (wp-admin → Hosting → Performance, or `wpcom-hosting-edge-cache-update purge`).
