# WordPress / WordPress.com MCP usage

Full setup: [`docs/MCP_SETUP.md`](../../docs/MCP_SETUP.md). Abilities the
engine registers: [`abilities.md`](abilities.md).

## Ground rules

1. **No ROH site exists yet.** The WordPress.com account connected to Claude
   Code has 7 sites, all unrelated production sites:
   PixelSpun, Fitment Foundry, R.O.G.U.E., Free Tha Solid, Tee Escapes,
   Gang Sheets Builder, National Bag Grabbers — **existing unrelated sites
   (do not modify)**.
2. Every site-specific MCP call must use the ROH site's numeric ID, verified
   with `wpcom-user-sites` in the same session.
3. Creating a site or buying a plan costs money → owner approval first.
4. Content goes in as **drafts**; publication needs a `website_publication`
   approval.

## Typical tool sequence (after the owner has created/approved the ROH site)

| Step | Tool | Notes |
|---|---|---|
| Identify site | `wpcom-user-sites` | match the ROH name/URL; record ID |
| Staging copy | `wpcom-staging-site-create` | on the ROH site only |
| Plugins | `wpcom-plugin-install` (WooCommerce, Stripe gateway), `wpcom-plugin-upload` (ROH plugin zips) | staging first |
| Theme | `wpcom-theme-upload` (`roh-heritage` zip), then `wpcom-switch-theme` | staging first |
| Policy pages | `wpcom-mcp-pages-create` with `status: draft` from `data/seed/pages/*.md` | never publish directly |
| Abilities | `search_remote_abilities`, `describe_remote_abilities`, `execute_remote_read_ability` | read-only first |
| Write abilities | `execute_remote_ability` | requires server approval + ROH approval |

Build zips from the repo:

```bash
cd wordpress/plugins && for p in roh-expedition-engine roh-passport roh-agent-hq; do zip -r "../../$p.zip" "$p"; done
cd ../themes && zip -r ../../roh-heritage.zip roh-heritage
```

## Self-hosted alternative

Use the official MCP Adapter (`mcp-adapter`, from `WordPress/mcp-adapter`,
version: verify at install time) with an application password for a
dedicated user. See `docs/MCP_SETUP.md` §1.
