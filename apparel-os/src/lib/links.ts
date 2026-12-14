// Route builders. Absolute links use the real deployment origin (APP_URL, else the request host).
export const links = {
  design: (id: string) => `/designs/${id}`,
  preview: (id: string) => `/designs/${id}/preview`,
  approve: (id: string) => `/designs/${id}/approve`,
  versions: (id: string) => `/designs/${id}/versions`,
  product: (id: string) => `/products/${id}/preview`,
  collection: (id: string) => `/collections/${id}`,
  order: (id: string) => `/orders/${id}`,
  agent: (id: string) => `/agents/${id}`,
  review: () => `/review`,
};
export function absolute(origin: string, p: string) {
  return new URL(p, origin).toString();
}

/** In-app link for an entity reference (undefined when the entity has no page of its own). */
export function entityHref(e: { kind: string; id: string }): string | undefined {
  switch (e.kind) {
    case "design": return links.design(e.id);
    case "product": return links.product(e.id);
    case "order": return links.order(e.id);
    case "collection": return links.collection(e.id);
    case "agent": return links.agent(e.id);
    case "trend": return "/trends";
    case "listing": return "/publisher";
    case "campaign": return "/marketing";
    case "inquiry": return "/orders?tab=inbox";
    default: return undefined;
  }
}
