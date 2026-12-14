import "server-only";
import type { Channel } from "../types";
import type { ChannelAdapter } from "./types";
import { shopify } from "./shopify";
import { woocommerce } from "./woocommerce";
import { etsy } from "./etsy";

export const ADAPTERS: Record<Channel, ChannelAdapter> = { shopify, woocommerce, etsy };
export const CHANNELS: Channel[] = ["etsy", "woocommerce", "shopify"];
