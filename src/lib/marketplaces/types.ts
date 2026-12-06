import type { CategoryMappingAttribute } from "../types";

export type ListingPayload = {
  barcode: string;
  title: string;
  productMainId: string;
  brandId: number;
  categoryId: number;
  quantity: number;
  stockCode: string;
  description: string;
  listPrice: number;
  salePrice: number;
  vatRate: number;
  images: string[];
  attributes: CategoryMappingAttribute[];
  dimensionalWeight?: number;
};

export type PriceStockItem = {
  barcode: string;
  quantity?: number;
  salePrice?: number;
  listPrice?: number;
};

export type BatchItemResult = { barcode: string; success: boolean; error?: string };
export type BatchResult = { done: boolean; items: BatchItemResult[] };

export type ApprovalResult = {
  barcode: string;
  status: "active" | "passive" | "pending_approval" | "rejected" | "not_found";
  reason?: string;
  marketplaceProductId?: string;
};

export type NormalizedOrderLine = {
  lineId: string;
  barcode: string | null;
  sku: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
};

export type NormalizedOrder = {
  marketplaceOrderId: string;
  orderNumber: string;
  status: string;
  customerName: string;
  customerEmail: string | null;
  shippingAddress: Record<string, unknown> | null;
  totalAmount: number;
  orderDate: string | null;
  cargoProvider: string | null;
  cargoTrackingNumber: string | null;
  cargoTrackingLink: string | null;
  lines: NormalizedOrderLine[];
  raw: unknown;
};

export type CategoryNode = { id: number; name: string; path: string; leaf: boolean };
export type CategoryAttribute = {
  id: number;
  name: string;
  required: boolean;
  allowCustom: boolean;
  varianter: boolean;
};
export type AttributeValue = { id: number; name: string };
export type Brand = { id: number; name: string };

export type NormalizedClaim = {
  claimId: string;
  orderNumber: string | null;
  claimDate: string | null;
  status: string;
  reason: string | null;
  customerNote: string | null;
  cargoTrackingNumber: string | null;
  items: { claimItemId: string; barcode: string | null; title: string; quantity: number; price: number; status: string; reason: string | null }[];
  raw: unknown;
};

export type NormalizedQuestion = {
  questionId: string;
  productName: string | null;
  productMainId: string | null;
  imageUrl: string | null;
  webUrl: string | null;
  customerName: string | null;
  text: string;
  status: string;
  askedAt: string | null;
  answerText: string | null;
  answeredAt: string | null;
};

export type NormalizedSettlement = {
  transactionId: string;
  transactionType: string;
  transactionDate: string | null;
  orderNumber: string | null;
  barcode: string | null;
  commissionRate: number | null;
  commissionAmount: number | null;
  sellerRevenue: number | null;
  debt: number | null;
  credit: number | null;
  paymentDate: string | null;
  raw: unknown;
};

export type BuyboxInfo = { barcode: string; buyboxOrder: number; buyboxPrice: number; hasMultipleSeller: boolean };

export interface MarketplaceClient {
  /* İsteğe bağlı yetenekler — pazaryeri desteklemiyorsa tanımlanmaz */
  fetchClaims?(since: Date, until?: Date): Promise<NormalizedClaim[]>;
  approveClaim?(claimId: string, claimItemIds: string[]): Promise<void>;
  fetchQuestions?(since: Date): Promise<NormalizedQuestion[]>;
  answerQuestion?(questionId: string, text: string): Promise<void>;
  fetchSettlements?(since: Date, until?: Date): Promise<NormalizedSettlement[]>;
  checkBuybox?(barcodes: string[]): Promise<BuyboxInfo[]>;

  testConnection(): Promise<string>;
  createProducts(items: ListingPayload[]): Promise<{ batchId: string | null }>;
  checkBatch(batchId: string): Promise<BatchResult>;
  checkApproval(barcodes: string[]): Promise<ApprovalResult[]>;
  updatePriceStock(items: PriceStockItem[]): Promise<{ batchId: string | null }>;
  fetchOrders(since: Date, until?: Date): Promise<NormalizedOrder[]>;
  searchCategories(query: string): Promise<CategoryNode[]>;
  getCategoryAttributes(categoryId: number): Promise<CategoryAttribute[]>;
  getAttributeValues(categoryId: number, attributeId: number): Promise<AttributeValue[]>;
  searchBrands(name: string): Promise<Brand[]>;
  setPackagePicking?(packageId: string, lines: { lineId: string; quantity: number }[]): Promise<void>;
}

export class MarketplaceError extends Error {
  constructor(
    message: string,
    public status?: number,
    public body?: unknown,
  ) {
    super(message);
  }
}
