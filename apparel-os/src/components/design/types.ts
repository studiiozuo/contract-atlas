import type { Collection, Design, DesignApproval, DesignVersion, Product, QcReport, SupplierProduct } from "@/lib/types";

export interface MockupUrls {
  front?: string;
  back?: string;
  closeup?: string;
  flat?: string;
  colors: { hex: string; url: string }[];
  lifestyle: string[];
  videos: string[];
}
export interface VersionView extends DesignVersion {
  artworkUrl?: string;
  downloadUrl?: string;
  urls: MockupUrls;
  qc?: QcReport;
}
export interface DesignCardData extends Design {
  version?: VersionView;
  versionNumber?: number;
  collectionName?: string;
  trendTitle?: string;
  garmentName?: string;
  garmentVerified?: boolean;
}
export interface DesignDetailData {
  design: DesignCardData;
  versions: VersionView[];
  approvals: DesignApproval[];
  product: Product | null;
  garment?: SupplierProduct;
  mode?: "token" | "session";
  expiresAt?: string;
}
export type { Collection };
