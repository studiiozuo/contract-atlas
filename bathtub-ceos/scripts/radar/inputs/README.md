# Radar manual inputs

These are the manual workflow for sources that have no live adapter, or whose hosts are blocked.
Add one row per lead or brand, and **only** add facts you have checked yourself, with the page you checked.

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

## similar.csv

Brands and services in your lane that SEC filings won't show (Instagram shops, Etsy, marketplaces). One row each:

| column | meaning |
|---|---|
| name | Brand or service name |
| url | Their public site (`https://` only; other links are not shown) |
| what | One line: what they sell and how it overlaps |
| tags | `;`-separated: `streetwear;apparel;dtc;founders;ai` (scored against your focus) |
| noted_on | `YYYY-MM-DD` you looked |
| notes | Free text |

The radar never contacts investors or other brands. Any outreach needs the founder's approval.
