// Catalog + persistent cart. Commerce truth lives in Shopify: we only hold variant IDs and
// hand the cart to the real Shopify cart page via a cart permalink with ?storefront=true,
// which keeps Shopify checkout, Shop Pay, discount codes, the Bundler set offer and inventory.
const CFG = window.P7_CONFIG || {};
export const SHOP = (CFG.shopDomain || 'https://www.per7ection.us').replace(/\/$/, '');
// Policy/page URLs captured from the live store point at www; after cut-over they live on SHOP.
export const shopUrl = (u) => String(u).replace(/^https:\/\/(www\.)?per7ection\.us/, SHOP);
const CART_KEY = 'p7.cart.v1';

let catalog = null;
const listeners = new Set();

export const asset = (p) => (p && !/^(https?:|data:)/.test(p) ? (CFG.assetBase || '') + p : p);

export async function loadCatalog() {
  if (catalog) return catalog;
  catalog = CFG.catalog || await (await fetch(asset('assets/catalog.json'))).json();
  if (CFG.live && Array.isArray(CFG.live.products)) mergeLive(CFG.live.products);
  catalog.byHandle = Object.fromEntries(catalog.products.map((p) => [p.handle, p]));
  return catalog;
}

// Live Shopify data (from the WordPress bridge) wins for price, availability and new products.
function mergeLive(live) {
  const known = Object.fromEntries(catalog.products.map((p) => [p.handle, p]));
  for (const lp of live) {
    const variants = lp.variants.map((v) => ({ id: v.id, title: v.title, price: v.price, compare_at_price: v.compare_at_price, available: v.available }));
    if (known[lp.handle]) {
      Object.assign(known[lp.handle], { title: lp.title, variants, price: Math.min(...variants.map((v) => +v.price)) });
    } else {
      catalog.products.push({
        id: lp.id, handle: lp.handle, title: lp.title, short: lp.title.replace(/^PER7ECTION\s+/, ''), colorway: null,
        description: (lp.body_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), url: `${SHOP}/products/${lp.handle}`,
        variants, price: Math.min(...variants.map((v) => +v.price)), palette: [], collections: [],
        images: lp.images.map((im, i) => ({ key: `${lp.handle}/${i}`, kind: i ? 'lifestyle' : 'packshot', w: im.width, h: im.height, remote: im.src, alt: lp.title, webp: {}, avif: {} })),
      });
    }
  }
  const liveHandles = new Set(live.map((p) => p.handle));
  catalog.products = catalog.products.filter((p) => liveHandles.has(p.handle)); // unpublished on Shopify -> hidden here
}

export const getCatalog = () => catalog;
export const product = (handle) => catalog?.byHandle[handle];
export const imagesOf = (p, kind) => p.images.filter((i) => (kind ? i.kind === kind : true) && !i.duplicate_of);
export const heroImage = (p) => imagesOf(p, 'packshot')[0] || p.images[0];
export const sizeChart = (p) => p.images.find((i) => i.kind === 'sizechart');
export const isAvailable = (p) => p.variants.some((v) => v.available);
export const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: catalog?.currency || 'USD' }).format(+n);

// Sibling colourway: same product name, other colour (Hoodie V2 Black <-> Hoodie V2 Pink)
export function siblings(p) {
  const base = (p.short || '').replace(/\s*(Pink|Black)$/i, '').trim();
  return catalog.products.filter((q) => q.colorway && (q.short || '').replace(/\s*(Pink|Black)$/i, '').trim() === base);
}
// The matching set piece (hoodie <-> sweats/shorts) in the same colourway/collection
export function setPartner(p) {
  const col = p.collections[0];
  return catalog.products.find((q) => q !== p && q.collections.includes(col) && q.colorway === p.colorway);
}

// ---------- cart ----------
function read() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
}
let lines = read();
function write() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(lines)); } catch { /* storage blocked: cart lives for this visit */ }
  listeners.forEach((fn) => fn(lines));
}
window.addEventListener('storage', (e) => { if (e.key === CART_KEY) { lines = read(); listeners.forEach((fn) => fn(lines)); } });

export const onCart = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const cartLines = () => lines.map((l) => {
  const p = product(l.handle); const v = p?.variants.find((x) => x.id === l.variantId);
  return p && v ? { ...l, product: p, variant: v } : null;
}).filter(Boolean);
export const cartCount = () => lines.reduce((n, l) => n + l.qty, 0);
export const cartSubtotal = () => cartLines().reduce((s, l) => s + l.qty * +l.variant.price, 0);

export function addToCart(handle, variantId, qty = 1) {
  const p = product(handle); const v = p?.variants.find((x) => x.id === variantId);
  if (!v || !v.available) throw new Error('That size is sold out');
  const ex = lines.find((l) => l.variantId === variantId);
  if (ex) ex.qty = Math.min(ex.qty + qty, 10); else lines.push({ handle, variantId, qty });
  write();
}
export function setQty(variantId, qty) {
  lines = qty <= 0 ? lines.filter((l) => l.variantId !== variantId) : lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(qty, 10) } : l));
  write();
}
export function clearUnavailable() {
  const before = lines.length;
  lines = lines.filter((l) => product(l.handle)?.variants.find((v) => v.id === l.variantId)?.available);
  if (lines.length !== before) write();
  return before - lines.length;
}

// Shopify cart permalink. storefront=true lands on the store's own /cart page (not straight to
// checkout) so cart-page apps such as the Bundler set discount still run.
export function checkoutUrl() {
  const items = lines.map((l) => `${l.variantId}:${l.qty}`).join(',');
  return items ? `${SHOP}/cart/${items}?storefront=true` : `${SHOP}/cart`;
}
export const links = {
  account: `${SHOP}/account`,
  track: `${SHOP}/apps/track123`,
  instagram: 'https://www.instagram.com/per7ectionn/',
  tiktok: 'https://www.tiktok.com/@per7ectionn',
  email: 'support@per7ection.net',
};
