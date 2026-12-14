import type { Channel, ListingPayload, Product } from "../types";

export interface NormalizedOrder {
  externalId: string;
  number: string;
  createdAt: string;
  customerLabel: string;
  items: { sku: string; title: string; quantity: number; unitPrice: number; size?: string; color?: string }[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  status: "paid" | "in_production" | "shipped" | "delivered" | "refunded" | "cancelled";
  tracking: { carrier?: string; number?: string; url?: string }[];
}
export interface PublishResult {
  externalId: string;
  liveUrl?: string; // only from the channel's response
  adminUrl?: string;
  state: "live" | "channel_draft";
  note?: string;
}
export interface ChannelAdapter {
  channel: Channel;
  label: string;
  secrets: { key: string; label: string; help: string; secret: boolean }[];
  configured(): Promise<boolean>;
  test(): Promise<{ ok: boolean; account?: string; detail: string }>;
  findBySku(sku: string): Promise<PublishResult | null>;
  publish(p: Product, l: ListingPayload, opts: { imageUrls: string[]; activate: boolean; existingId?: string }): Promise<PublishResult>;
  pause(externalId: string): Promise<void>;
  fetchOrders(since: Date): Promise<NormalizedOrder[]>;
}
