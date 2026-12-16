# 01 — Existing site audit & backup (Agent 01, Brand Intelligence)

Snapshot taken **2026-12-16** from `https://www.per7ection.us` using public storefront endpoints only. Nothing on the store was changed.
Raw backup: `backup/2026-12-16/`, which holds the catalog JSON, 20 page HTML files, 53 original photos and their SHA-256 checksums. Rerun it with `python3 pipeline/backup.py`. The original photos (138 MB) are git-ignored and their checksums are kept in `originals.sha256`.

## Platform (verified, not assumed)
| Item | Finding |
|---|---|
| Commerce platform | **Shopify**. The theme object is `"Copy of LIV - PER7ECTION - 12/7 SHOOT - DEC 7"`: Dawn 16.2.0 with custom `p7-*` sections. |
| Checkout | Shopify checkout with Shop Pay. Cart permalinks redirect to `shop.app` / `checkouts/cn/…`. |
| Set discount ("Set −$20") | **Bundler** app (`bundler.nice-team.net`). It runs on the Shopify cart page. |
| Order tracking | Track123 app at `/apps/track123`. The footer's `pages/track-order` link does not exist. |
| SMS | **Postscript** script present. The shipping policy says customers are updated "through sms and on our brand instagram". |
| Accounts | Shopify customer accounts (`/account`). |
| CORS | `/products.json` sends **no** `Access-Control-Allow-Origin`. A different domain must fetch it server-side. |

## Brand identity
- **Name and wordmark:** PER7ECTION. The "7" replaces the T; the wordmark is set as `PER 7 ECT` / `PER7ECTION`.
- **Mark:** a circular "7L" monogram, served at `/cdn/shop/t/26/assets/liv-mark-white.png` (360×360 white, transparent). It's also printed on hoodie backs, and the pipeline extracts it losslessly from the black hoodie pack shot (`app/assets/brand/emblem.png`).
- **Secondary marks:** the white asterisk on the hood and sweat legs, the "$P" / "PER7ECTION" chest graphic, and the line "OUR LIFESTYLES ARE PERFECT".
- **Tagline:** "Our Lifestyles Are Per7ect". Ticker copy: "Los Angeles, CA · FREE U.S. SHIPPING".
- **Story (verbatim source: /pages/about-us):** founded in March 2024 in Los Angeles by Soloman Brown at age 16. Seven stands for "spiritual perfection, completeness, and divine purpose".
- **Colours (measured from product photography):** brand pink `#F899DF` (median of the V2 pink pack shots), black `#0A0A0A`, white.
- **Current fonts:** Inter (body) and Archivo (custom sections).
- **Photography:** night street shoots in a luxury LA shopping district with holiday décor, models wearing the product. Plus white-background studio pack shots (Photoroom) and one flat lay on concrete per set.

## Catalog (6 published products; prices and availability at snapshot time)
| Product | Handle | Price | Sizes (availability) | Photos: pack / on-body / size chart |
|---|---|---|---|---|
| PER7ECTION Sweats "V2" - Pink | `per7ection-sweats-v2-pink` | $75.00 | S, M, L, XL (sold out), 2XL (sold out) | 1 / 5 / 1 |
| PER7ECTION Hoodie "V2" - Pink | `per7ection-hoodie-v2-pink` | $80.00 | S, M, L, XL (sold out), 2XL (sold out) | 2 / 7 / 1 |
| PER7ECTION Sweats "V2" - Black | `per7ection-sweats-v2-black` | $75.00 | S (sold out), M (sold out), L, XL, 2XL | 1 / 8 / 1 |
| PER7ECTION Hoodie "V2" - Black | `per7ection-v2-hoodie-black` | $80.00 | S, M, L, XL, 2XL | 2 / 7 / 1 |
| PER7ECTION Nylon Shorts | `per87ection-signature-nylon-shorts` | $75.00 | S, M, L, XL (sold out), 2XL (sold out) | 1 / 5 / 1 |
| PER7ECTION Nylon/Windbreaker Hoodie | `per7ection-signature-nylon-hoodie` | $75.00 | S, M, L (sold out), XL (sold out), 2XL (sold out) | 2 / 6 / 1 |

Every product has a single option, **Size** (S–2XL), which makes 30 variants in total. Every variant ID was checked against Shopify's cart permalink; see `docs/test-results/links.json`. The nylon shorts handle `per87ection-…` is a typo on the live store. It's kept unchanged because changing it would break existing links.

**Collections with published products:** `v2-sweatsuits` ("Our PER7ECT LIFESTYLE Sets "V2"", 4 products) and `signature-nylon-pieces` (2 products).
`beanies`, `zip-up-hoodies` ("Fall Collection"), `hoooodies`, `sweats` and `sweat-uits` exist but expose **no published products**. They're omitted rather than shown empty.

**Descriptions:** all four V2 products share one paragraph about bringing back the first sweatsuits. The nylon pieces have specific copy: premium nylon, embroidered branding, adjustable waistband, zippered back pocket, full-zip, true-to-size. Copy is used verbatim, and **no care instructions, fabric weights or fit claims were invented.**

## Navigation and policies (all preserved)
Home · V2 Black · V2 Pink · Nylon set · Shop everything · About · Contact · Size guide · Terms & Policies · Privacy · Refund · Shipping · Terms of Service · Track order · Account · Search · Instagram `@per7ectionn` · TikTok `@per7ectionn`.

- **Contact:** `support@per7ection.net`.
- **Shipping:** pre-made items ship within 2–3 days via USPS domestic. Pre-order releases take 3–6 weeks. Lost or stolen packages and incorrect addresses are the buyer's responsibility.
- **Refunds:** all sales final; contact support for a wrong size or wrong product.
- **Promotions shown:** "FREE U.S. SHIPPING" and the Bundler set offer ("Set with … sweats: $20 off"). The redesign links to the Shopify cart so Bundler can still apply the offer, but it doesn't restate the $20 figure, because that amount is controlled in the Bundler app.

## Problems found on the live site
1. `/pages/size-guide` is linked but returns **404**. The real size charts exist as the last image of every product, and the redesign uses those images as the size guide.
2. `/pages/track-order` returns 404. Real tracking lives at `/apps/track123`.
3. Several collections are empty or duplicated (`hoooodies`, `sweats`, `sweat-uits`).
4. The nylon hoodie gallery and the shorts gallery share four identical lifestyle photos. The duplicate detector flags them and the showroom avoids showing them twice.
