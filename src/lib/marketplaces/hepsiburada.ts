import "server-only";
import type { AccountCredentials } from "../types";
import {
  MarketplaceError,
  type MarketplaceClient,
  type NormalizedOrder,
  type PriceStockItem,
} from "./types";

/**
 * Hepsiburada (BETA). Resmî dokümana erişilemediği için endpoint'ler
 * üçüncü taraf kaynaklardan derlenmiştir; canlıya almadan önce
 * Hepsiburada entegrasyon ekibinden/portalından doğrulayın.
 *
 * Desteklenen: fiyat/stok güncelleme, sipariş çekme.
 * Ürün açma: Hepsiburada'da ürünler katalog eşleştirmesiyle açılır; panelden
 * eşleştirin, "merchantSku" olarak ürün barkodunu kullanın, fiyat/stok buradan güncellenir.
 */
const unsupported = (what: string) => async (): Promise<never> => {
  throw new MarketplaceError(`Hepsiburada: ${what} bu sürümde desteklenmiyor`);
};

export class HepsiburadaClient implements MarketplaceClient {
  private auth: string;
  private ua: string;
  private listingBase: string;
  private orderBase: string;

  constructor(
    private merchantId: string,
    credentials: AccountCredentials,
    environment: "prod" | "stage",
  ) {
    if (!credentials.apiSecret) throw new MarketplaceError("Hepsiburada Secret Key eksik");
    this.auth = "Basic " + Buffer.from(`${merchantId}:${credentials.apiSecret}`).toString("base64");
    this.ua = credentials.username || "dropship-panel";
    const sit = environment === "stage" ? "-sit" : "";
    this.listingBase = `https://listing-external${sit}.hepsiburada.com`;
    this.orderBase = `https://oms-external${sit}.hepsiburada.com`;
  }

  private async req<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: this.auth,
        "User-Agent": this.ua,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    let json: unknown = text;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    if (!res.ok) {
      throw new MarketplaceError(
        `Hepsiburada ${res.status}: ${typeof json === "string" ? json.slice(0, 300) : JSON.stringify(json).slice(0, 300)}`,
        res.status,
        json,
      );
    }
    return json as T;
  }

  async testConnection() {
    await this.req(
      `${this.listingBase}/listings/merchantid/${encodeURIComponent(this.merchantId)}?offset=0&limit=1`,
    );
    return "Bağlantı başarılı (Hepsiburada listing servisi yanıt verdi)";
  }

  async updatePriceStock(items: PriceStockItem[]) {
    const body = items.map((i) => ({
      merchantSku: i.barcode,
      ...(i.salePrice != null ? { price: i.salePrice } : {}),
      ...(i.quantity != null ? { availableStock: i.quantity } : {}),
    }));
    const res = await this.req<{ id?: string }>(
      `${this.listingBase}/listings/merchantid/${encodeURIComponent(this.merchantId)}/inventory-uploads`,
      { method: "POST", body: JSON.stringify(body) },
    );
    return { batchId: res?.id ?? null };
  }

  async fetchOrders(since: Date, until = new Date()): Promise<NormalizedOrder[]> {
    const fmt = (d: Date) => d.toISOString().slice(0, 19);
    const out: NormalizedOrder[] = [];
    for (let offset = 0; offset < 5000; offset += 50) {
      type Res = { items?: HbOrder[]; totalCount?: number } | HbOrder[];
      const res = await this.req<Res>(
        `${this.orderBase}/orders/merchantid/${encodeURIComponent(this.merchantId)}` +
          `?offset=${offset}&limit=50&begindate=${fmt(since)}&enddate=${fmt(until)}`,
      );
      const items = Array.isArray(res) ? res : res.items ?? [];
      out.push(...items.map(normalizeHbOrder));
      if (items.length < 50) break;
    }
    return out;
  }

  createProducts = unsupported("ürün oluşturma");
  checkBatch = unsupported("batch sorgulama");
  checkApproval = unsupported("onay sorgulama");
  searchCategories = unsupported("kategori arama");
  getCategoryAttributes = unsupported("kategori özellikleri");
  getAttributeValues = unsupported("özellik değerleri");
  searchBrands = unsupported("marka arama");
}

type HbOrder = Record<string, unknown> & {
  id?: string;
  orderId?: string;
  orderNumber?: string;
  status?: string;
  orderDate?: string;
  customerName?: string;
  totalPrice?: { amount?: number } | number;
  shippingAddress?: Record<string, unknown>;
  cargoCompany?: string;
  barcode?: string;
  items?: Record<string, unknown>[];
  merchantSKU?: string;
  merchantSku?: string;
  productName?: string;
  quantity?: number;
};

function normalizeHbOrder(o: HbOrder): NormalizedOrder {
  const total =
    typeof o.totalPrice === "number" ? o.totalPrice : Number(o.totalPrice?.amount ?? 0);
  const lines = (o.items?.length ? o.items : [o]).map((l, i) => ({
    lineId: String(l.lineItemId ?? l.id ?? i),
    barcode: (l.merchantSKU ?? l.merchantSku ?? l.barcode ?? null) as string | null,
    sku: (l.merchantSKU ?? l.merchantSku ?? null) as string | null,
    title: String(l.productName ?? l.name ?? ""),
    quantity: Number(l.quantity ?? 1),
    unitPrice: Number(
      (l.unitPrice as { amount?: number })?.amount ?? (l.price as { amount?: number })?.amount ?? l.price ?? 0,
    ),
  }));
  return {
    marketplaceOrderId: String(o.id ?? o.orderId ?? o.orderNumber),
    orderNumber: String(o.orderNumber ?? o.id ?? ""),
    status: String(o.status ?? ""),
    customerName: String(o.customerName ?? (o.shippingAddress?.name as string) ?? ""),
    customerEmail: (o.shippingAddress?.email as string) ?? null,
    shippingAddress: o.shippingAddress ?? null,
    totalAmount: total,
    orderDate: o.orderDate ? new Date(o.orderDate).toISOString() : null,
    cargoProvider: o.cargoCompany ?? null,
    cargoTrackingNumber: null,
    cargoTrackingLink: null,
    lines,
    raw: o,
  };
}
