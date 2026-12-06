import "server-only";
import type { AccountCredentials, AccountSettings } from "../types";
import {
  MarketplaceError,
  type ApprovalResult,
  type BuyboxInfo,
  type NormalizedClaim,
  type NormalizedQuestion,
  type NormalizedSettlement,
  type AttributeValue,
  type BatchResult,
  type Brand,
  type CategoryAttribute,
  type CategoryNode,
  type ListingPayload,
  type MarketplaceClient,
  type NormalizedOrder,
  type PriceStockItem,
} from "./types";

/**
 * Trendyol Satıcı API istemcisi (developers.trendyol.com, Ürün V2 / Sipariş V2).
 * - Kimlik: Basic base64(apiKey:apiSecret), User-Agent "{sellerId} - SelfIntegration"
 * - Limit: aynı endpoint'e 10 sn'de en fazla 50 istek
 */
type Config = {
  sellerId: string;
  credentials: AccountCredentials;
  settings: AccountSettings;
  environment: "prod" | "stage";
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chunk = <T,>(arr: T[], size: number) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

let categoryCache: { at: number; tree: CategoryNode[] } | null = null;

export class TrendyolClient implements MarketplaceClient {
  private base: string;
  private auth: string;
  private ua: string;

  constructor(private cfg: Config) {
    if (!cfg.credentials.apiKey || !cfg.credentials.apiSecret) {
      throw new MarketplaceError("Trendyol API Key / API Secret eksik");
    }
    this.base =
      cfg.environment === "stage" ? "https://stageapigw.trendyol.com" : "https://apigw.trendyol.com";
    this.auth =
      "Basic " +
      Buffer.from(`${cfg.credentials.apiKey}:${cfg.credentials.apiSecret}`).toString("base64");
    this.ua = `${cfg.sellerId} - SelfIntegration`;
  }

  private async req<T>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        Authorization: this.auth,
        "User-Agent": this.ua,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 429 && attempt < 4) {
      await sleep(2500 * (attempt + 1));
      return this.req(method, path, body, attempt + 1);
    }
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    if (!res.ok) {
      const msg =
        (json as { errors?: { message?: string }[] })?.errors?.map((e) => e.message).join("; ") ||
        (json as { message?: string })?.message ||
        (typeof json === "string" ? json.slice(0, 300) : "") ||
        res.statusText;
      if (res.status === 401) throw new MarketplaceError("Trendyol kimlik doğrulama hatası (API bilgilerini kontrol edin)", 401, json);
      throw new MarketplaceError(`Trendyol ${res.status}: ${msg}`, res.status, json);
    }
    return json as T;
  }

  private get seller() {
    return encodeURIComponent(this.cfg.sellerId);
  }

  async testConnection() {
    const data = await this.req<{ totalElements?: number }>(
      "GET",
      `/integration/product/sellers/${this.seller}/products/approved?page=0&size=1`,
    );
    return `Bağlantı başarılı. Onaylı ürün sayısı: ${data?.totalElements ?? 0}`;
  }

  async createProducts(items: ListingPayload[]) {
    const s = this.cfg.settings;
    const body = {
      items: items.map((p) => ({
        barcode: p.barcode,
        title: p.title.slice(0, 100),
        productMainId: p.productMainId.slice(0, 40),
        brandId: p.brandId,
        categoryId: p.categoryId,
        quantity: p.quantity,
        stockCode: p.stockCode.slice(0, 100),
        dimensionalWeight: p.dimensionalWeight ?? 1,
        description: (p.description || p.title).slice(0, 30000),
        currencyType: "TRY",
        listPrice: p.listPrice,
        salePrice: p.salePrice,
        vatRate: p.vatRate,
        images: p.images.slice(0, 8).map((url) => ({ url })),
        attributes: p.attributes.map((a) =>
          a.attributeValueId != null
            ? { attributeId: a.attributeId, attributeValueId: a.attributeValueId }
            : { attributeId: a.attributeId, customAttributeValue: a.customAttributeValue },
        ),
        ...(s.cargoProviders?.length ? { cargoProviders: s.cargoProviders } : {}),
        ...(s.deliveryDuration != null ? { deliveryOption: { deliveryDuration: s.deliveryDuration } } : {}),
        ...(s.shipmentAddressId ? { shipmentAddressId: s.shipmentAddressId } : {}),
        ...(s.returningAddressId ? { returningAddressId: s.returningAddressId } : {}),
      })),
    };
    const res = await this.req<{ batchRequestId?: string }>(
      "POST",
      `/integration/product/sellers/${this.seller}/v2/products`,
      body,
    );
    return { batchId: res?.batchRequestId ?? null };
  }

  async checkBatch(batchId: string): Promise<BatchResult> {
    type Item = {
      requestItem?: { barcode?: string; product?: { barcode?: string } };
      status?: string;
      failureReasons?: (string | { message?: string })[];
    };
    const res = await this.req<{ status?: string; items?: Item[] }>(
      "GET",
      `/integration/product/sellers/${this.seller}/products/batch-requests/${encodeURIComponent(batchId)}`,
    );
    const items = (res.items ?? []).map((it) => ({
      barcode: it.requestItem?.barcode ?? it.requestItem?.product?.barcode ?? "",
      success: it.status === "SUCCESS",
      error: it.failureReasons?.length
        ? it.failureReasons.map((f) => (typeof f === "string" ? f : f.message)).join("; ")
        : it.status === "FAILED"
          ? "Bilinmeyen hata"
          : undefined,
      pending: it.status === "IN_PROGRESS",
    }));
    const done =
      res.status ? res.status === "COMPLETED" : items.length > 0 && items.every((i) => !i.pending);
    return { done, items: items.map(({ barcode, success, error }) => ({ barcode, success, error })) };
  }

  async checkApproval(barcodes: string[]): Promise<ApprovalResult[]> {
    const out = new Map<string, ApprovalResult>();
    for (const group of chunk(barcodes, 50)) {
      const qs = group.map((b) => `barcodes=${encodeURIComponent(b)}`).join("&");
      type Approved = {
        content?: {
          contentId?: number;
          variants?: { barcode: string; onSale?: boolean; archived?: boolean; locked?: boolean; blacklisted?: boolean; lockReason?: string }[];
        }[];
      };
      const approved = await this.req<Approved>(
        "GET",
        `/integration/product/sellers/${this.seller}/products/approved?${qs}&size=100`,
      );
      for (const c of approved.content ?? []) {
        for (const v of c.variants ?? []) {
          const blocked = v.archived || v.locked || v.blacklisted;
          out.set(v.barcode, {
            barcode: v.barcode,
            status: v.onSale && !blocked ? "active" : "passive",
            reason: v.locked ? v.lockReason ?? "Kilitli" : v.blacklisted ? "Kara listede" : v.archived ? "Arşivde" : undefined,
            marketplaceProductId: c.contentId ? String(c.contentId) : undefined,
          });
        }
      }
      const missing = group.filter((b) => !out.has(b));
      if (!missing.length) continue;
      type Unapproved = {
        content?: { barcode: string; status?: string; rejectReasonDetails?: { rejectReason?: string; rejectReasonDetail?: string }[] }[];
      };
      const unapproved = await this.req<Unapproved>(
        "GET",
        `/integration/product/sellers/${this.seller}/products/unapproved?${missing
          .map((b) => `barcodes=${encodeURIComponent(b)}`)
          .join("&")}&size=100`,
      );
      for (const p of unapproved.content ?? []) {
        out.set(p.barcode, {
          barcode: p.barcode,
          status: p.status === "rejected" ? "rejected" : "pending_approval",
          reason: p.rejectReasonDetails
            ?.map((r) => [r.rejectReason, r.rejectReasonDetail].filter(Boolean).join(": "))
            .join("; "),
        });
      }
    }
    return barcodes.map((b) => out.get(b) ?? { barcode: b, status: "not_found" });
  }

  async updatePriceStock(items: PriceStockItem[]) {
    let last: string | null = null;
    for (const group of chunk(items, 1000)) {
      const res = await this.req<{ batchRequestId?: string }>(
        "POST",
        `/integration/inventory/sellers/${this.seller}/products/price-and-inventory`,
        { items: group },
      );
      last = res?.batchRequestId ?? last;
    }
    return { batchId: last };
  }

  async fetchOrders(since: Date, until = new Date()): Promise<NormalizedOrder[]> {
    const orders: NormalizedOrder[] = [];
    const TWO_WEEKS = 14 * 24 * 3600 * 1000 - 60_000;
    let start = Math.max(since.getTime(), until.getTime() - 30 * 24 * 3600 * 1000);
    while (start < until.getTime()) {
      const end = Math.min(start + TWO_WEEKS, until.getTime());
      for (let page = 0; page < 50; page++) {
        const res = await this.req<{ totalPages?: number; content?: TrendyolPackage[] }>(
          "GET",
          `/integration/order/sellers/${this.seller}/v2/orders?startDate=${start}&endDate=${end}` +
            `&page=${page}&size=200&orderByField=PackageLastModifiedDate&orderByDirection=DESC`,
        );
        for (const p of res.content ?? []) orders.push(normalizeTrendyolOrder(p));
        if (!res.totalPages || page + 1 >= res.totalPages) break;
      }
      start = end;
    }
    return orders;
  }

  private async categoryTree(): Promise<CategoryNode[]> {
    if (categoryCache && Date.now() - categoryCache.at < 24 * 3600 * 1000) return categoryCache.tree;
    type Node = { id: number; name: string; subCategories?: Node[] };
    const res = await this.req<{ categories: Node[] }>("GET", "/integration/product/product-categories");
    const flat: CategoryNode[] = [];
    const walk = (nodes: Node[], prefix: string) => {
      for (const n of nodes) {
        const path = prefix ? `${prefix} > ${n.name}` : n.name;
        const leaf = !n.subCategories?.length;
        flat.push({ id: n.id, name: n.name, path, leaf });
        if (!leaf) walk(n.subCategories!, path);
      }
    };
    walk(res.categories ?? [], "");
    categoryCache = { at: Date.now(), tree: flat };
    return flat;
  }

  async searchCategories(query: string) {
    const q = query.toLocaleLowerCase("tr").trim();
    const tree = await this.categoryTree();
    return tree
      .filter((c) => c.leaf && c.path.toLocaleLowerCase("tr").includes(q))
      .slice(0, 50);
  }

  async getCategoryAttributes(categoryId: number): Promise<CategoryAttribute[]> {
    type Res = {
      categoryAttributes?: {
        allowCustom: boolean;
        required: boolean;
        varianter: boolean;
        attribute: { id: number; name: string };
      }[];
    };
    const res = await this.req<Res>("GET", `/integration/product/categories/${categoryId}/attributes`);
    return (res.categoryAttributes ?? []).map((a) => ({
      id: a.attribute.id,
      name: a.attribute.name,
      required: a.required,
      allowCustom: a.allowCustom,
      varianter: a.varianter,
    }));
  }

  async getAttributeValues(categoryId: number, attributeId: number): Promise<AttributeValue[]> {
    const values: AttributeValue[] = [];
    for (let page = 0; page < 10; page++) {
      const res = await this.req<{
        totalPages?: number;
        content?: { attributeValueId: number; attributeValue: string }[];
      }>(
        "GET",
        `/integration/product/categories/${categoryId}/attributes/${attributeId}/values?page=${page}&size=1000`,
      );
      values.push(...(res.content ?? []).map((v) => ({ id: v.attributeValueId, name: v.attributeValue })));
      if (!res.totalPages || page + 1 >= res.totalPages) break;
    }
    return values;
  }

  async searchBrands(name: string): Promise<Brand[]> {
    const res = await this.req<Brand[] | { brands?: Brand[] }>(
      "GET",
      `/integration/product/brands/by-name?name=${encodeURIComponent(name.trim())}`,
    );
    const list = Array.isArray(res) ? res : res?.brands ?? [];
    return list.map((b) => ({ id: b.id, name: b.name }));
  }

  /* ---------------- İadeler (claims) ---------------- */
  async fetchClaims(since: Date, until = new Date()): Promise<NormalizedClaim[]> {
    type Claim = {
      id?: string;
      claimId?: string;
      orderNumber?: string;
      claimDate?: number;
      cargoTrackingNumber?: number | string;
      items?: {
        orderLine?: { barcode?: string; productName?: string; price?: number };
        claimItems?: {
          id: string;
          claimItemStatus?: { name?: string };
          customerClaimItemReason?: { name?: string };
          trendyolClaimItemReason?: { name?: string };
          customerNote?: string;
        }[];
      }[];
    };
    const out: NormalizedClaim[] = [];
    for (let page = 0; page < 20; page++) {
      const res = await this.req<{ totalPages?: number; content?: Claim[] }>(
        "GET",
        `/integration/order/sellers/${this.seller}/claims?startDate=${since.getTime()}&endDate=${until.getTime()}&page=${page}&size=200`,
      );
      for (const c of res.content ?? []) {
        const items = (c.items ?? []).flatMap((it) =>
          (it.claimItems ?? []).map((ci) => ({
            claimItemId: ci.id,
            barcode: it.orderLine?.barcode ?? null,
            title: it.orderLine?.productName ?? "",
            quantity: 1,
            price: Number(it.orderLine?.price ?? 0),
            status: ci.claimItemStatus?.name ?? "",
            reason: ci.customerClaimItemReason?.name ?? ci.trendyolClaimItemReason?.name ?? null,
          })),
        );
        const first = (c.items ?? [])[0]?.claimItems?.[0];
        out.push({
          claimId: String(c.id ?? c.claimId),
          orderNumber: c.orderNumber ?? null,
          claimDate: c.claimDate ? new Date(c.claimDate).toISOString() : null,
          status: items[0]?.status ?? "",
          reason: items[0]?.reason ?? null,
          customerNote: first?.customerNote ?? null,
          cargoTrackingNumber: c.cargoTrackingNumber != null ? String(c.cargoTrackingNumber) : null,
          items,
          raw: c,
        });
      }
      if (!res.totalPages || page + 1 >= res.totalPages) break;
    }
    return out;
  }

  async approveClaim(claimId: string, claimItemIds: string[]) {
    await this.req("PUT", `/integration/order/sellers/${this.seller}/claims/${encodeURIComponent(claimId)}/items/approve`, {
      claimLineItemIdList: claimItemIds,
      params: {},
    });
  }

  /* ---------------- Müşteri soruları ---------------- */
  async fetchQuestions(since: Date): Promise<NormalizedQuestion[]> {
    type Q = {
      id: number;
      text: string;
      userName?: string;
      showUserName?: boolean;
      status: string;
      productMainId?: string;
      productName?: string;
      imageUrl?: string;
      webUrl?: string;
      creationDate?: number;
      answer?: { text?: string; creationDate?: number };
    };
    const out: NormalizedQuestion[] = [];
    for (let page = 0; page < 10; page++) {
      const res = await this.req<{ totalPages?: number; content?: Q[] }>(
        "GET",
        `/integration/qna/sellers/${this.seller}/questions/filter?startDate=${since.getTime()}&endDate=${Date.now()}&page=${page}&size=200&orderByDirection=DESC`,
      );
      for (const q of res.content ?? []) {
        out.push({
          questionId: String(q.id),
          productName: q.productName ?? null,
          productMainId: q.productMainId ?? null,
          imageUrl: q.imageUrl ?? null,
          webUrl: q.webUrl ?? null,
          customerName: q.showUserName ? q.userName ?? null : null,
          text: q.text,
          status: q.status,
          askedAt: q.creationDate ? new Date(q.creationDate).toISOString() : null,
          answerText: q.answer?.text ?? null,
          answeredAt: q.answer?.creationDate ? new Date(q.answer.creationDate).toISOString() : null,
        });
      }
      if (!res.totalPages || page + 1 >= res.totalPages) break;
    }
    return out;
  }

  async answerQuestion(questionId: string, text: string) {
    if (text.trim().length < 10) throw new MarketplaceError("Cevap en az 10 karakter olmalı");
    await this.req("POST", `/integration/qna/sellers/${this.seller}/questions/${encodeURIComponent(questionId)}/answers`, { text: text.slice(0, 2000) });
  }

  /* ---------------- Hakediş (finance) ---------------- */
  async fetchSettlements(since: Date, until = new Date()): Promise<NormalizedSettlement[]> {
    type S = {
      id: string;
      transactionDate?: number;
      barcode?: string;
      transactionType: string;
      debt?: number;
      credit?: number;
      commissionRate?: number;
      commissionAmount?: number;
      sellerRevenue?: number;
      orderNumber?: string;
      paymentDate?: number;
    };
    const out: NormalizedSettlement[] = [];
    const WINDOW = 15 * 86400_000 - 60_000; // en fazla 15 gün
    for (const type of ["Sale", "Return", "Discount", "Coupon"]) {
      for (let start = since.getTime(); start < until.getTime(); start += WINDOW) {
        const end = Math.min(start + WINDOW, until.getTime());
        for (let page = 0; page < 20; page++) {
          const res = await this.req<{ totalPages?: number; content?: S[] }>(
            "GET",
            `/integration/finance/che/sellers/${this.seller}/settlements?transactionType=${type}&startDate=${start}&endDate=${end}&page=${page}&size=500`,
          );
          for (const r of res.content ?? []) {
            out.push({
              transactionId: String(r.id),
              transactionType: r.transactionType ?? type,
              transactionDate: r.transactionDate ? new Date(r.transactionDate).toISOString() : null,
              orderNumber: r.orderNumber ?? null,
              barcode: r.barcode ?? null,
              commissionRate: r.commissionRate ?? null,
              commissionAmount: r.commissionAmount ?? null,
              sellerRevenue: r.sellerRevenue ?? null,
              debt: r.debt ?? null,
              credit: r.credit ?? null,
              paymentDate: r.paymentDate ? new Date(r.paymentDate).toISOString() : null,
              raw: r,
            });
          }
          if (!res.totalPages || page + 1 >= res.totalPages) break;
        }
      }
    }
    return out;
  }

  /* ---------------- Rakip fiyat (buybox) ---------------- */
  async checkBuybox(barcodes: string[]): Promise<BuyboxInfo[]> {
    const out: BuyboxInfo[] = [];
    for (const group of chunk(barcodes, 10)) {
      const res = await this.req<{ buyboxInfo?: BuyboxInfo[] }>(
        "POST",
        `/integration/product/sellers/${this.seller}/products/buybox-information`,
        { barcodes: group },
      );
      out.push(...(res.buyboxInfo ?? []));
    }
    return out;
  }

  async setPackagePicking(packageId: string, lines: { lineId: string; quantity: number }[]) {
    await this.req(
      "PUT",
      `/integration/order/sellers/${this.seller}/shipment-packages/${encodeURIComponent(packageId)}`,
      {
        lines: lines.map((l) => ({ lineId: Number(l.lineId), quantity: l.quantity })),
        params: {},
        status: "Picking",
      },
    );
  }
}

type TrendyolPackage = {
  shipmentPackageId?: number;
  id?: number;
  orderNumber: string;
  status?: string;
  shipmentPackageStatus?: string;
  orderDate?: number;
  customerFirstName?: string;
  customerLastName?: string;
  customerEmail?: string;
  shipmentAddress?: Record<string, unknown>;
  packageTotalPrice?: number;
  packageGrossAmount?: number;
  totalPrice?: number;
  cargoProviderName?: string;
  cargoTrackingNumber?: number | string;
  cargoTrackingLink?: string;
  lines?: {
    lineId?: number;
    id?: number;
    barcode?: string;
    stockCode?: string;
    merchantSku?: string;
    productName?: string;
    quantity?: number;
    lineUnitPrice?: number;
    price?: number;
  }[];
};

function normalizeTrendyolOrder(p: TrendyolPackage): NormalizedOrder {
  const id = String(p.shipmentPackageId ?? p.id ?? p.orderNumber);
  return {
    marketplaceOrderId: id,
    orderNumber: p.orderNumber,
    status: p.shipmentPackageStatus ?? p.status ?? "",
    customerName: [p.customerFirstName, p.customerLastName].filter(Boolean).join(" "),
    customerEmail: p.customerEmail ?? null,
    shippingAddress: p.shipmentAddress ?? null,
    totalAmount: Number(p.packageTotalPrice ?? p.totalPrice ?? p.packageGrossAmount ?? 0),
    orderDate: p.orderDate ? new Date(p.orderDate).toISOString() : null,
    cargoProvider: p.cargoProviderName ?? null,
    cargoTrackingNumber: p.cargoTrackingNumber != null ? String(p.cargoTrackingNumber) : null,
    cargoTrackingLink: p.cargoTrackingLink ?? null,
    lines: (p.lines ?? []).map((l, i) => ({
      lineId: String(l.lineId ?? l.id ?? i),
      barcode: l.barcode ?? null,
      sku: l.stockCode ?? l.merchantSku ?? null,
      title: l.productName ?? "",
      quantity: Number(l.quantity ?? 1),
      unitPrice: Number(l.lineUnitPrice ?? l.price ?? 0),
    })),
    raw: p,
  };
}
