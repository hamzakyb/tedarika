import type {
  ApprovalResult,
  BuyboxInfo,
  NormalizedClaim,
  NormalizedQuestion,
  NormalizedSettlement,
  AttributeValue,
  Brand,
  CategoryAttribute,
  CategoryNode,
  MarketplaceClient,
  NormalizedOrder,
} from "../marketplaces/types";
import { getStore } from "./store";

/** Demo modunda Trendyol/Hepsiburada API'si yerine geçen sahte istemci. */
const CATEGORIES: CategoryNode[] = [
  [1001, "Giyim > Erkek > Tişört"], [1002, "Giyim > Erkek > Polo Yaka Tişört"], [1003, "Giyim > Kadın > Tişört"],
  [1004, "Giyim > Kadın > Elbise"], [1005, "Giyim > Kadın > Abiye & Mezuniyet Elbisesi"],
  [2001, "Kozmetik > Cilt Bakımı > Serum"], [2002, "Kozmetik > Cilt Bakımı > Yüz Kremi"], [2003, "Kozmetik > Güneş Ürünleri > Güneş Kremi"],
  [3001, "Ev & Yaşam > Mutfak > Kesme Tahtası"], [3002, "Ev & Yaşam > Mutfak > Termos"], [3003, "Ev & Yaşam > Mutfak > Saklama Kabı"], [3004, "Ev & Yaşam > Mutfak > Mutfak Gereçleri"],
  [4001, "Elektronik > Ses Sistemleri > Kulaklık"], [4002, "Elektronik > Telefon Aksesuarları > Şarj Cihazı"], [4003, "Elektronik > Telefon Aksesuarları > Araç Tutucu"], [4004, "Elektronik > Giyilebilir Teknoloji > Akıllı Saat Kordonu"],
].map(([id, path]) => ({ id: id as number, name: String(path).split(" > ").pop()!, path: path as string, leaf: true }));

const ATTRS: (CategoryAttribute & { values: AttributeValue[] })[] = [
  { id: 47, name: "Renk", required: true, allowCustom: true, varianter: false, values: ["Siyah", "Beyaz", "Lacivert", "Pembe", "Çok Renkli"].map((n, i) => ({ id: i + 1, name: n })) },
  { id: 338, name: "Beden", required: true, allowCustom: false, varianter: true, values: ["XS", "S", "M", "L", "XL", "Standart"].map((n, i) => ({ id: 100 + i, name: n })) },
  { id: 346, name: "Yaş Grubu", required: true, allowCustom: false, varianter: false, values: ["Yetişkin", "Çocuk"].map((n, i) => ({ id: 200 + i, name: n })) },
  { id: 179, name: "Menşei", required: false, allowCustom: false, varianter: false, values: [] },
];

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
let orderSeq = 0;

export class DemoMarketplaceClient implements MarketplaceClient {
  constructor(private accountId: string) {}
  async testConnection() { return "Demo bağlantı başarılı (gerçek API çağrısı yapılmadı)"; }
  async createProducts() { return { batchId: `demo-batch-${Date.now()}` }; }
  async checkBatch() { return { done: true, items: [] }; }
  async checkApproval(barcodes: string[]): Promise<ApprovalResult[]> {
    return barcodes.map((b) =>
      hash(b) % 7 === 0
        ? { barcode: b, status: "rejected", reason: "Ürün açıklaması yetersiz (demo)" }
        : { barcode: b, status: "active", marketplaceProductId: String(700000000 + (hash(b) % 99999)) },
    );
  }
  async updatePriceStock() { return { batchId: `demo-inv-${Date.now()}` }; }
  async fetchOrders(): Promise<NormalizedOrder[]> {
    // Satıştaki ilanlardan 1 yeni sipariş üret
    const store = getStore();
    const active = (store.listings ?? []).filter((l) => l.account_id === this.accountId && l.status === "active");
    if (!active.length) return [];
    const l = active[(Date.now() / 1000 | 0) % active.length];
    const p = (store.products ?? []).find((x) => x.id === l.product_id);
    orderSeq++;
    const id = `${Date.now()}${orderSeq}`;
    return [{
      marketplaceOrderId: `demo-${id}`,
      orderNumber: `109${id.slice(-8)}`,
      status: "Created",
      customerName: ["Deniz Yıldız", "Ali Koç", "Merve Aksoy"][orderSeq % 3],
      customerEmail: null,
      shippingAddress: { fullName: "Demo Müşteri", address1: "Demo Mah. Örnek Sok. No:1", district: "Beşiktaş", city: "İstanbul", phone: "05xx xxx xx xx" },
      totalAmount: Number(l.sale_price),
      orderDate: new Date().toISOString(),
      cargoProvider: "Trendyol Express",
      cargoTrackingNumber: String(7330000000000 + (Date.now() % 1000000)),
      cargoTrackingLink: null,
      lines: [{ lineId: id, barcode: String(l.barcode), sku: String(p?.supplier_sku ?? ""), title: String(p?.title ?? ""), quantity: 1, unitPrice: Number(l.sale_price) }],
      raw: null,
    }];
  }
  async searchCategories(q: string) {
    const s = q.toLocaleLowerCase("tr");
    return CATEGORIES.filter((c) => c.path.toLocaleLowerCase("tr").includes(s));
  }
  async getCategoryAttributes(categoryId: number) {
    return ATTRS.filter((a) => a.id !== 338 || categoryId < 2000).map(({ id, name, required, allowCustom, varianter }) => ({ id, name, required, allowCustom, varianter }));
  }
  async getAttributeValues(_c: number, attributeId: number) {
    return ATTRS.find((a) => a.id === attributeId)?.values ?? [];
  }
  async searchBrands(name: string): Promise<Brand[]> {
    return name.trim() ? [{ id: 10000 + (hash(name) % 9000), name: name.trim() }] : [];
  }
  async setPackagePicking() {}

  async fetchClaims(): Promise<NormalizedClaim[]> {
    const store = getStore();
    const delivered = (store.orders ?? []).filter((o) => o.account_id === this.accountId && o.marketplace_status === "Delivered").slice(0, 1);
    return delivered.map((o) => {
      const item = (store.order_items ?? []).find((i) => i.order_id === o.id);
      return {
        claimId: `CLM-${String(o.order_number).slice(-5)}`,
        orderNumber: String(o.order_number),
        claimDate: new Date().toISOString(),
        status: "Created",
        reason: "Ürün açıklamadaki gibi değil",
        customerNote: "Rengi fotoğraftan farklı.",
        cargoTrackingNumber: "7349999999999",
        items: item ? [{ claimItemId: `ci-${o.id}`, barcode: String(item.barcode), title: String(item.title), quantity: 1, price: Number(item.unit_price), status: "Created", reason: "Ürün açıklamadaki gibi değil" }] : [],
        raw: null,
      };
    });
  }
  async approveClaim() {}

  async fetchQuestions(): Promise<NormalizedQuestion[]> {
    const store = getStore();
    const l = (store.listings ?? []).find((x) => x.account_id === this.accountId && x.status === "active");
    const p = (store.products ?? []).find((x) => x.id === l?.product_id);
    if (!p) return [];
    return [{
      questionId: `Q-${Date.now() % 100000}`,
      productName: String(p.title),
      productMainId: String(p.supplier_sku),
      imageUrl: (p.images as string[])[0] ?? null,
      webUrl: null,
      customerName: "Deniz Y.",
      text: "Kargoya ne zaman verilir? Faturalı mı gönderiyorsunuz?",
      status: "WAITING_FOR_ANSWER",
      askedAt: new Date().toISOString(),
      answerText: null,
      answeredAt: null,
    }];
  }
  async answerQuestion(_id: string, text: string) {
    if (text.trim().length < 10) throw new Error("Cevap en az 10 karakter olmalı");
  }

  async fetchSettlements(): Promise<NormalizedSettlement[]> {
    const store = getStore();
    return (store.orders ?? [])
      .filter((o) => o.account_id === this.accountId && ["Delivered", "Shipped"].includes(String(o.marketplace_status)))
      .map((o, i) => {
        const amount = Number(o.total_amount);
        return {
          transactionId: `TX-${7000 + i}`,
          transactionType: "Sale",
          transactionDate: String(o.order_date),
          orderNumber: String(o.order_number),
          barcode: null,
          commissionRate: 19.5,
          commissionAmount: Math.round(amount * 19.5) / 100,
          sellerRevenue: Math.round(amount * 80.5) / 100,
          debt: 0,
          credit: amount,
          paymentDate: new Date(Date.now() + 7 * 86400_000).toISOString(),
          raw: null,
        };
      });
  }

  async checkBuybox(barcodes: string[]): Promise<BuyboxInfo[]> {
    const store = getStore();
    return barcodes.map((b) => {
      const l = (store.listings ?? []).find((x) => x.barcode === b && x.account_id === this.accountId);
      const ours = Number(l?.sale_price ?? 100);
      const mode = hash(b) % 3;
      if (mode === 0) return { barcode: b, buyboxOrder: 1, buyboxPrice: ours, hasMultipleSeller: true };
      if (mode === 1) return { barcode: b, buyboxOrder: 2 + (hash(b) % 3), buyboxPrice: Math.round(ours * (0.92 + (hash(b) % 5) / 100) * 100) / 100, hasMultipleSeller: true };
      return { barcode: b, buyboxOrder: 1, buyboxPrice: ours, hasMultipleSeller: false };
    });
  }
}
