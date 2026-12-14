"""Write woocommerce/products.json from the default catalog (the exact payloads the
dashboard's "Sync to WooCommerce" sends). Usage: python3 scripts/export_woo_products.py"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from app.catalog import DEFAULT_PACKAGES, DEFAULT_UPGRADES  # noqa: E402
from app.integrations.woocommerce import product_payload  # noqa: E402

out = {
    "_note": ("Reference configuration. Prices are editable in the Command Center (Catalog) and pushed "
              "with 'Sync to WooCommerce', which matches products by SKU. All products are virtual. "
              "The Monthly package is sold one month at a time unless WooCommerce Subscriptions is installed."),
    "packages": [product_payload(p, "package") for p in DEFAULT_PACKAGES],
    "upgrades": [product_payload(u, "upgrade") for u in DEFAULT_UPGRADES],
    "webhook": {"name": "Studio order updates", "topic": "order.updated",
                "delivery_url": "https://YOUR-STUDIO-API/webhooks/woocommerce",
                "secret": "same value as WC_WEBHOOK_SECRET", "api_version": "wp_api_v3"},
}
path = pathlib.Path(__file__).resolve().parents[1] / "woocommerce" / "products.json"
path.write_text(json.dumps(out, indent=2) + "\n")
print(f"wrote {path} ({len(out['packages'])} packages, {len(out['upgrades'])} upgrades)")
