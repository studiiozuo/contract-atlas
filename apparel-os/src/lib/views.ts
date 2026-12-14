import "server-only";
import { db } from "./db";
import type { Collection, Design, DesignApproval, DesignVersion, MockupSet, Product, SupplierProduct, Trend } from "./types";
import { signedAssetPath } from "./storage";
import { versionsOf } from "./services/designs";
import { listGarments } from "./services/catalog";

const TTL = 6 * 3600;
const url = (id?: string) => (id ? signedAssetPath(id, { ttlSec: TTL }) : Promise.resolve(undefined));

export interface MockupUrls {
  front?: string;
  back?: string;
  closeup?: string;
  flat?: string;
  colors: { hex: string; url: string }[];
  lifestyle: string[];
  videos: string[];
}
export async function mockupUrls(m: MockupSet): Promise<MockupUrls> {
  return {
    front: await url(m.front),
    back: await url(m.back),
    closeup: await url(m.closeup),
    flat: await url(m.flat),
    colors: await Promise.all(Object.entries(m.colors ?? {}).map(async ([hex, id]) => ({ hex, url: (await url(id))! }))),
    lifestyle: (await Promise.all((m.lifestyle ?? []).map((id) => url(id)))).filter(Boolean) as string[],
    videos: (await Promise.all((m.videos ?? []).map((id) => url(id)))).filter(Boolean) as string[],
  };
}

export interface VersionView extends DesignVersion {
  artworkUrl?: string;
  downloadUrl?: string;
  urls: MockupUrls;
}
export async function versionView(v: DesignVersion, designName: string): Promise<VersionView> {
  return {
    ...v,
    artworkUrl: await url(v.artworkAssetId),
    downloadUrl: v.artworkAssetId ? await signedAssetPath(v.artworkAssetId, { ttlSec: TTL, download: `${designName.replace(/[^\w-]+/g, "-").toLowerCase()}-v${v.number}.png` }) : undefined,
    urls: await mockupUrls(v.mockups),
  };
}

export interface DesignCard extends Design {
  version?: VersionView;
  versionNumber?: number;
  collectionName?: string;
  trendTitle?: string;
  garmentName?: string;
  garmentVerified?: boolean;
}

export async function designCards(designs: Design[]): Promise<DesignCard[]> {
  const [versions, collections, trends, garments] = await Promise.all([
    db.list<DesignVersion>("design_versions"),
    db.list<Collection>("collections"),
    db.list<Trend>("trends"),
    listGarments(),
  ]);
  const vmap = new Map(versions.map((v) => [v.id, v]));
  return Promise.all(
    designs.map(async (d) => {
      const v = d.currentVersionId ? vmap.get(d.currentVersionId) : undefined;
      const g = garments.find((x) => x.id === d.garmentId);
      return {
        ...d,
        version: v ? await versionView(v, d.name) : undefined,
        versionNumber: v?.number,
        collectionName: collections.find((c) => c.id === d.collectionId)?.name,
        trendTitle: trends.find((t) => t.id === d.trendId)?.title,
        garmentName: g?.name,
        garmentVerified: g?.verified,
      };
    }),
  );
}

export async function designDetail(id: string) {
  const d = await db.get<Design>("designs", id);
  if (!d) return null;
  const [card] = await designCards([d]);
  const versions = await Promise.all((await versionsOf(id)).map((v) => versionView(v, d.name)));
  const approvals = (await db.list<DesignApproval>("design_approvals")).filter((a) => a.designId === id).sort((a, b) => b.at.localeCompare(a.at));
  const product = d.productId ? await db.get<Product>("products", d.productId) : null;
  const garment: SupplierProduct | undefined = (await listGarments()).find((g) => g.id === d.garmentId);
  return { design: card, versions, approvals, product, garment };
}
