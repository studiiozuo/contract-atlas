# Radar manual inputs

These are the manual workflow for sources that have no live adapter, or whose hosts are blocked.
Add one row per lead or product, and **only** add facts you have checked yourself, with the page you checked.

## investors.csv

| column | meaning |
|---|---|
| name | Fund, syndicate, accelerator, crowdfunding portal or angel group (organisations only, no private individuals' contact details) |
| kind | `angel-group`, `vc`, `accelerator`, `crowdfunding`, `grant`, `strategic` |
| stages | `;`-separated: `pre-seed;seed` |
| check_min_usd / check_max_usd | Typical cheque range as published by them; leave blank if unknown |
| focus | `;`-separated tags: `consumer;apparel;dtc` |
| geo | `;`-separated: `US;remote` |
| source_url | Where you verified it (their site, a public filing) |
| verified_on | `YYYY-MM-DD`; rows older than 180 days are flagged "re-verify" |
| warm_intro | `yes` if you have a real mutual connection |
| notes | Free text |

## competitors.csv

One row per product you checked on a competitor's public store: `brand,domain,product,category,price_usd,compare_at_usd,available,url,captured_on`.
`category` is one of `tee`, `hoodie`, `cap`, `robe`, `other`. `available` is `yes`/`no`.

The radar never contacts investors or competitors. Any outreach needs the founder's approval.
