import "server-only";
import type { AccountCredentials } from "../types";
import { MarketplaceError, type MarketplaceClient, type NormalizedOrder, type PriceStockItem } from "./types";

/**
 * n11 REST API (developer.n11.com):
 *  - Sipariş listeleme: GET https://api.n11.com/rest/delivery/v1/shipmentPackages
 *  - Fiyat/stok:        POST https://api.n11.com/ms/product/tasks/price-stock-update
 * Kimlik: appKey / appSecret başlıkları. Ürün açma n11 panelinden yapılır;
 * eşleşme stok kodu (= panelde ürün barkodu/stok kodu) üzerinden olur.
 */
const unsupported = (what: string) => async (): Promise<never> => {
  throw new MarketplaceError(`n11: ${what} bu sürümde desteklenmiyor`);
};

const chunk = <T,>(arr: T[], size: number) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

export class N11Client implements MarketplaceClient {
  private headers: Record<string, string>;
  constructor(credentials: AccountCredentials) {
    if (!credentials.apiKey || !credentials.apiSecret) throw new MarketplaceError("n11 appKey ve appSecret gerekli");
    this.headers = { appKey: credentials.apiKey, appSecret: credentials.apiSecret, "Content-Type": "application/json", Accept: "application/json" };
  }

  private async req<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, { ...init, headers: { ...this.headers, ...(init.headers ?? {}) }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    const text = await res.text();
    let json: unknown = text;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    if (!res.ok) throw new MarketplaceError(`n11 ${res.status}: ${typeof json === "string" ? json.slice(0, 300) : JSON.stringify(json).slice(0, 300)}`, res.status, json);
    return json as T;
  }

  async testConnection() {
    await this.req(`https://api.n11.com/rest/delivery/v1/shipmentPackages?page=0&size=1`);
    return "Bağlantı başarılı (n11 sipariş servisi yanıt verdi)";
  }

  async fetchOrders(since: Date, until = new Date()): Promise<NormalizedOrder[]> {
    type Pkg = {
      id: number;
      orderNumber: string;
      shipmentPackageStatus?: string;
      totalAmount?: number;
      cargoTrackingNumber?: string;
      cargoProviderName?: string;
      lastModifiedDate?: number;
      customerfullName?: string;
      shippingAddress?: Record<string, unknown>;
      lines?: { orderLineId: number; barcode?: string; stockCode?: string; productName?: string; quantity?: number; price?: number }[];
    };
    const out: NormalizedOrder[] = [];
    for (let page = 0; page < 50; page++) {
      const res = await this.req<{ totalPages?: number; content?: Pkg[] }>(
        `https://api.n11.com/rest/delivery/v1/shipmentPackages?startDate=${since.getTime()}&endDate=${until.getTime()}&page=${page}&size=100&orderByDirection=DESC`,
      );
      for (const p of res.content ?? []) {
        out.push({
          marketplaceOrderId: String(p.id),
          orderNumber: p.orderNumber,
          status: p.shipmentPackageStatus ?? "",
          customerName: p.customerfullName ?? "",
          customerEmail: null,
          shippingAddress: p.shippingAddress ?? null,
          totalAmount: Number(p.totalAmount ?? 0),
          orderDate: p.lastModifiedDate ? new Date(p.lastModifiedDate).toISOString() : null,
          cargoProvider: p.cargoProviderName ?? null,
          cargoTrackingNumber: p.cargoTrackingNumber ?? null,
          cargoTrackingLink: null,
          lines: (p.lines ?? []).map((l) => ({
            lineId: String(l.orderLineId),
            barcode: l.barcode ?? l.stockCode ?? null,
            sku: l.stockCode ?? null,
            title: l.productName ?? "",
            quantity: Number(l.quantity ?? 1),
            unitPrice: Number(l.price ?? 0),
          })),
          raw: p,
        });
      }
      if (!res.totalPages || page + 1 >= res.totalPages) break;
    }
    return out;
  }

  async updatePriceStock(items: PriceStockItem[]) {
    let last: string | null = null;
    for (const group of chunk(items, 1000)) {
      const res = await this.req<{ id?: number; status?: string; reasons?: string[] }>(`https://api.n11.com/ms/product/tasks/price-stock-update`, {
        method: "POST",
        body: JSON.stringify({
          payload: {
            integrator: "DropshipPanel",
            skus: group.map((i) => ({
              stockCode: i.barcode,
              quantity: i.quantity,
              salePrice: i.salePrice != null ? Number(i.salePrice.toFixed(2)) : undefined,
              listPrice: i.listPrice != null ? Number(Math.max(i.listPrice, (i.salePrice ?? 0) + 0.01).toFixed(2)) : undefined,
              currencyType: "TL",
            })),
          },
        }),
      });
      if (res.status === "REJECT") throw new MarketplaceError(`n11 görevi reddetti: ${(res.reasons ?? []).join("; ")}`);
      last = res.id != null ? String(res.id) : last;
    }
    return { batchId: last };
  }

  createProducts = unsupported("ürün oluşturma");
  checkBatch = unsupported("batch sorgulama");
  checkApproval = unsupported("onay sorgulama");
  searchCategories = unsupported("kategori arama");
  getCategoryAttributes = unsupported("kategori özellikleri");
  getAttributeValues = unsupported("özellik değerleri");
  searchBrands = unsupported("marka arama");
}
