import { CATALOG, CATALOG_B, INITIAL_COUNT, VARIANT_INDEXES, imageFor, type CatalogItem } from "./catalog";

export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_EMAIL = "demo@dropship.local";

export function isDemo() {
  return process.env.DEMO_MODE === "1" || process.env.NEXT_PUBLIC_DEMO_MODE === "1";
}

export type Row = Record<string, unknown> & { id: string };
export type Store = Record<string, Row[]>;

const g = globalThis as unknown as { __demoStore?: Store };

export function getStore(): Store {
  if (!g.__demoStore) g.__demoStore = seed();
  return g.__demoStore;
}

export function resetStore() {
  g.__demoStore = seed();
}

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function seed(): Store {
  const u = DEMO_USER_ID;
  const base = (id: string, h = 48) => ({ id, user_id: u, created_at: ago(h), updated_at: ago(h) });
  const port = process.env.PORT ?? "3000";

  const supplierId = "11111111-0000-4000-8000-000000000001";
  const accountId = "22222222-0000-4000-8000-000000000001";
  const hbAccountId = "22222222-0000-4000-8000-000000000002";

  const suppliers: Row[] = [
    {
      ...base(supplierId, 72),
      name: "Demo Toptan A.Ş.",
      feed_url: `http://localhost:${port}/api/demo-feed`,
      feed_format: "xml",
      item_path: "Urunler.Urun",
      field_mapping: {
        sku: "stok_kodu", barcode: "barkod", title: "urun_adi", brand: "marka", category: "kategori",
        price: "bayi_fiyati", stock: "stok", vat: "kdv", description: "aciklama", images: "resimler.resim",
        model_code: "model_kodu", color: "renk", size: "beden",
      },
      contact_email: "siparis@demotoptan.example",
      contact_phone: "0212 000 00 00",
      notes: "Siparişler bayi paneli üzerinden verilir. Kargo: Trendyol anlaşmalı kargo kodu iletilmeli.",
      active: true,
      last_synced_at: ago(2),
      last_sync_status: "success",
      last_sync_message: `${INITIAL_COUNT} ürün güncellendi, 0 ürün feed'de yok (pasif), 0 satır atlandı`,
    },
  ];

  const supplierB = "11111111-0000-4000-8000-000000000002";
  suppliers.push({
    ...base(supplierB, 30),
    name: "Ucuz Depo Ltd.",
    feed_url: `http://localhost:${port}/api/demo-feed?s=2`,
    feed_format: "xml",
    item_path: "Urunler.Urun",
    field_mapping: { sku: "stok_kodu", barcode: "barkod", title: "urun_adi", brand: "marka", category: "kategori", price: "bayi_fiyati", stock: "stok", vat: "kdv", images: "resimler.resim" },
    contact_email: "bayi@ucuzdepo.example",
    contact_phone: "0216 000 00 00",
    notes: "Bazı ürünleri daha ucuza veriyor; stokları dalgalı.",
    active: true,
    last_synced_at: ago(3),
    last_sync_status: "success",
    last_sync_message: "4 ürün güncellendi",
  });

  const toProduct = (c: CatalogItem, id: string, supplier: string, h: number): Row => ({
    ...base(id, h),
    supplier_id: supplier,
    supplier_sku: c.sku,
    model_code: c.model ?? null,
    barcode: c.barcode,
    title: c.title,
    description: `<p>${c.title}. Demo ürün açıklaması.</p>`,
    brand: c.brand,
    category_name: c.category,
    images: [imageFor(c.sku, 1), imageFor(c.sku, 2)],
    cost_price: c.price,
    currency: "TRY",
    stock: c.stock,
    vat_rate: c.vat,
    desi: 1,
    attributes: Object.fromEntries([["color", c.color], ["size", c.size]].filter(([, v]) => v)),
    is_active: true,
    optimized_title: null,
    optimized_description: null,
    use_optimized: false,
    raw: null,
  });

  const products: Row[] = CATALOG.slice(0, INITIAL_COUNT).map((c, i) =>
    toProduct(c, `33333333-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, supplierId, 70 - i),
  );
  VARIANT_INDEXES.forEach((ci, k) => products.push(toProduct(CATALOG[ci], `33333333-0000-4000-8000-0000000001${String(k).padStart(2, "0")}`, supplierId, 60)));
  CATALOG_B.forEach((c, k) => products.push(toProduct(c, `33333333-0000-4000-8000-0000000002${String(k).padStart(2, "0")}`, supplierB, 28)));

  const marketplace_accounts: Row[] = [
    {
      ...base(accountId, 72),
      marketplace: "trendyol",
      name: "Trendyol Mağazam",
      seller_id: "123456",
      credentials: { apiKey: "demo", apiSecret: "demo" },
      environment: "prod",
      settings: { deliveryDuration: 2 },
      active: true,
      last_order_sync_at: ago(1),
    },
    {
      ...base(hbAccountId, 60),
      marketplace: "hepsiburada",
      name: "Hepsiburada Mağazam",
      seller_id: "demo-merchant",
      credentials: { apiSecret: "demo", username: "demo" },
      environment: "prod",
      settings: {},
      active: true,
      last_order_sync_at: null,
    },
  ];

  const pricing_rules: Row[] = [
    {
      ...base("44444444-0000-4000-8000-000000000001"),
      name: "Trendyol genel", marketplace: "trendyol", supplier_id: null, category_contains: null,
      min_cost: null, max_cost: null, commission_rate: 21, markup_rate: 25, shipping_cost: 42.5,
      extra_cost: 5, min_profit: 25, list_price_markup: 15, rounding: "0.90", stock_buffer: 1,
      min_stock: 2, priority: 0, active: true,
    },
    {
      ...base("44444444-0000-4000-8000-000000000002"),
      name: "Kozmetik (düşük komisyon)", marketplace: "trendyol", supplier_id: null, category_contains: "Kozmetik",
      min_cost: null, max_cost: null, commission_rate: 15, markup_rate: 30, shipping_cost: 42.5,
      extra_cost: 5, min_profit: 30, list_price_markup: 20, rounding: "0.90", stock_buffer: 2,
      min_stock: 3, priority: 10, active: true,
    },
  ];

  const mapped = [
    ["Giyim > Erkek > Tişört", 1001, "Giyim > Erkek > Tişört"],
    ["Kozmetik > Cilt Bakımı > Serum", 2001, "Kozmetik > Cilt Bakımı > Serum"],
    ["Kozmetik > Cilt Bakımı > Krem", 2002, "Kozmetik > Cilt Bakımı > Yüz Kremi"],
    ["Elektronik > Kulaklık", 4001, "Elektronik > Ses Sistemleri > Kulaklık"],
  ] as const;
  const category_mappings: Row[] = mapped.map(([src, id, name], i) => ({
    ...base(`55555555-0000-4000-8000-00000000000${i + 1}`),
    account_id: accountId,
    source_category: src,
    marketplace_category_id: id,
    marketplace_category_name: name,
    default_brand_id: null,
    default_brand_name: null,
    attributes: [{ attributeId: 47, name: "Renk", attributeValueId: 1, valueName: "Siyah" }],
  }));

  // İlanlar: farklı durumlarda
  const statuses: [number, string, string | null][] = [
    [0, "active", null], [1, "active", null], [2, "passive", null],
    [5, "active", null], [6, "active", null], [7, "pending_approval", null],
    [11, "active", null],
    [3, "needs_mapping", "Kategori eşleştirmesi yok: Giyim > Kadın > Elbise"],
    [8, "needs_mapping", "Kategori eşleştirmesi yok: Ev & Yaşam > Mutfak > Kesme Tahtası"],
    [12, "rejected", "Görsel kalitesi yetersiz: Görseller 1200x1800 boyutunda olmalıdır"],
  ];
  const listings: Row[] = statuses.map(([idx, status, err], i) => {
    const p = products[idx];
    const sale = Math.round(((Number(p.cost_price) + 47.5) * 1.25) / 0.79) + 0.9;
    return {
      ...base(`66666666-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, 40 - i),
      product_id: p.id,
      account_id: accountId,
      marketplace: "trendyol",
      barcode: p.barcode,
      sale_price: sale,
      list_price: Math.round(sale * 1.15) + 0.9,
      stock: status === "active" ? Math.max(0, Number(p.stock) - 1) : 0,
      status,
      marketplace_product_id: status === "active" ? String(700000000 + i) : null,
      batch_request_id: null,
      last_error: err,
      price_locked: false,
      last_pushed_price: sale,
      last_pushed_stock: Number(p.stock) - 1,
      last_synced_at: ago(3),
    };
  });

  const customers = ["Ayşe Yılmaz", "Mehmet Demir", "Zeynep Kaya", "Emre Çelik", "Elif Şahin", "Burak Arslan", "Selin Aydın", "Can Öztürk"];
  const cities = [["İstanbul", "Kadıköy"], ["Ankara", "Çankaya"], ["İzmir", "Bornova"], ["Bursa", "Nilüfer"], ["Antalya", "Muratpaşa"], ["Eskişehir", "Tepebaşı"], ["Konya", "Selçuklu"], ["Kocaeli", "İzmit"]];
  const orderSpecs: [number[], string, string, number][] = [
    [[0], "Created", "pending", 1],
    [[5, 6], "Created", "pending", 3],
    [[11], "Picking", "ordered", 8],
    [[1], "Shipped", "shipped", 30],
    [[0, 11], "Delivered", "delivered", 80],
    [[6], "Delivered", "delivered", 120],
    [[5], "Cancelled", "cancelled", 50],
    [[1], "Created", "pending", 0.5],
  ];
  const orders: Row[] = [];
  const order_items: Row[] = [];
  orderSpecs.forEach(([idxs, mStatus, sStatus, h], i) => {
    const id = `77777777-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
    const [city, district] = cities[i % cities.length];
    const name = customers[i % customers.length];
    let total = 0;
    let cost = 0;
    idxs.forEach((pi, j) => {
      const p = products[pi];
      const l = listings.find((x) => x.product_id === p.id);
      const price = Number(l?.sale_price ?? Number(p.cost_price) * 1.8);
      total += price;
      cost += Number(p.cost_price) + 47.5;
      order_items.push({
        ...base(`88888888-0000-4000-8000-${String(i * 10 + j + 1).padStart(12, "0")}`, h),
        order_id: id, product_id: p.id, supplier_id: supplierId,
        marketplace_line_id: String(5000000 + i * 10 + j), barcode: p.barcode, sku: p.supplier_sku,
        title: p.title, quantity: 1, unit_price: price, unit_cost: p.cost_price,
      });
    });
    orders.push({
      ...base(id, h),
      account_id: accountId,
      marketplace: "trendyol",
      marketplace_order_id: String(3000000000 + i),
      order_number: String(10912345670 + i * 37),
      marketplace_status: mStatus,
      customer_name: name,
      customer_email: null,
      shipping_address: {
        fullName: name, address1: `${["Atatürk", "Cumhuriyet", "İnönü", "Gazi"][i % 4]} Mah. ${10 + i}. Sok. No:${3 + i} D:${1 + (i % 7)}`,
        district, city, postalCode: "34000", phone: "05xx xxx xx xx",
      },
      total_amount: Math.round(total * 100) / 100,
      total_cost: Math.round(cost * 100) / 100,
      estimated_profit: Math.round((total * 0.79 - cost) * 100) / 100,
      currency: "TRY",
      order_date: ago(h),
      cargo_provider: "Trendyol Express",
      cargo_tracking_number: String(7330000000000 + i * 1111),
      cargo_tracking_link: null,
      supplier_status: sStatus,
      supplier_order_ref: sStatus !== "pending" && sStatus !== "cancelled" ? `DT-${2400 + i}` : null,
      notes: null,
      raw: null,
    });
  });

  const logEntries: [string, string, string, number][] = [
    ["orders", "success", "Trendyol Mağazam: 3 sipariş paketi senkronize edildi", 1],
    ["stock_price", "success", "Trendyol Mağazam: 4 ilanın fiyat/stoğu gönderildi", 1.1],
    ["approval_check", "partial", "Trendyol Mağazam: 0 batch kalemi, 0 hata; 6 satışta, 1 reddedildi", 1.2],
    ["supplier_import", "success", `Demo Toptan A.Ş.: ${INITIAL_COUNT} ürün güncellendi`, 2],
    ["listing_create", "partial", "Trendyol Mağazam: 8 ürün gönderildi, 2 ürün kategori eşleştirmesi bekliyor, 0 hata", 30],
  ];
  const sync_logs: Row[] = logEntries.map(([kind, status, message, h], i) => ({
    ...base(`99999999-0000-4000-8000-00000000000${i + 1}`, h),
    kind, status, message, details: null,
  }));

  // ---- İadeler
  const returns: Row[] = [
    {
      ...base("aaaaaaaa-0000-4000-8000-000000000001", 20),
      account_id: accountId, marketplace: "trendyol", claim_id: "CLM-90001", order_number: orders[4].order_number, order_id: orders[4].id,
      claim_date: ago(20), marketplace_status: "Created", reason: "Beden uymadı", customer_note: "Bir beden büyük olsaydı iyi olurdu.",
      items: [{ claimItemId: "ci-1", barcode: products[0].barcode, title: products[0].title, quantity: 1, price: 276.9, status: "Created", reason: "Beden uymadı" }],
      total_amount: 276.9, cargo_tracking_number: "7340000000001", supplier_status: "pending", notes: null, raw: null,
    },
    {
      ...base("aaaaaaaa-0000-4000-8000-000000000002", 70),
      account_id: accountId, marketplace: "trendyol", claim_id: "CLM-90002", order_number: orders[5].order_number, order_id: orders[5].id,
      claim_date: ago(70), marketplace_status: "Accepted", reason: "Ürün hasarlı geldi", customer_note: "Kapak kırık.",
      items: [{ claimItemId: "ci-2", barcode: products[6].barcode, title: products[6].title, quantity: 1, price: 311.9, status: "Accepted", reason: "Ürün hasarlı geldi" }],
      total_amount: 311.9, cargo_tracking_number: "7340000000002", supplier_status: "shipped_back", notes: "Tedarikçi değişim için onay verdi.", raw: null,
    },
  ];

  // ---- Müşteri soruları
  const qp = [products[5], products[11], products[0]];
  const questions: Row[] = [
    { ...base("bbbbbbbb-0000-4000-8000-000000000001", 2), account_id: accountId, marketplace: "trendyol", question_id: "Q-5001", product_name: qp[0].title, product_main_id: qp[0].supplier_sku, product_id: qp[0].id, image_url: (qp[0].images as string[])[0], web_url: null, customer_name: "Ayşe K.", text: "Hassas ciltlere uygun mu? Parfüm içeriyor mu?", status: "WAITING_FOR_ANSWER", asked_at: ago(2), answer_text: null, answered_at: null, ai_suggestion: null },
    { ...base("bbbbbbbb-0000-4000-8000-000000000002", 5), account_id: accountId, marketplace: "trendyol", question_id: "Q-5002", product_name: qp[1].title, product_main_id: qp[1].supplier_sku, product_id: qp[1].id, image_url: (qp[1].images as string[])[0], web_url: null, customer_name: null, text: "iPhone 15 ile uyumlu mu, şarj kutusu kaç saat dayanıyor?", status: "WAITING_FOR_ANSWER", asked_at: ago(5), answer_text: null, answered_at: null, ai_suggestion: null },
    { ...base("bbbbbbbb-0000-4000-8000-000000000003", 40), account_id: accountId, marketplace: "trendyol", question_id: "Q-5003", product_name: qp[2].title, product_main_id: qp[2].supplier_sku, product_id: qp[2].id, image_url: (qp[2].images as string[])[0], web_url: null, customer_name: "Mehmet D.", text: "Kalıbı dar mı, bir beden büyük mü almalıyım?", status: "ANSWERED", asked_at: ago(40), answer_text: "Merhaba, ürünümüz standart kalıptır; normal bedeninizi tercih edebilirsiniz. İyi alışverişler dileriz.", answered_at: ago(38), ai_suggestion: null },
  ];

  // ---- Hakediş (teslim edilen/kargodaki siparişler)
  const settlements: Row[] = orders
    .filter((o) => ["Delivered", "Shipped"].includes(String(o.marketplace_status)))
    .map((o, i) => {
      const amount = Number(o.total_amount);
      const rate = 19.5;
      return {
        ...base(`cccccccc-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, 10),
        account_id: accountId, transaction_id: `TX-${7000 + i}`, transaction_type: "Sale", transaction_date: o.order_date,
        order_number: o.order_number, barcode: null, commission_rate: rate, commission_amount: Math.round(amount * rate) / 100,
        seller_revenue: Math.round(amount * (100 - rate)) / 100, debt: 0, credit: amount, payment_date: ago(-24 * 7), raw: null,
      };
    });

  // ---- Bildirimler
  const notifications: Row[] = [
    { ...base("dddddddd-0000-4000-8000-000000000001", 0.3), kind: "order", title: "1 yeni sipariş", body: "Trendyol Mağazam · Erkek Oversize Baskılı Tişört", href: "/orders?supplier_status=pending", read_at: null },
    { ...base("dddddddd-0000-4000-8000-000000000002", 1.5), kind: "stock", title: "2 ürün kritik stokta", body: "SPF 50 Güneş Koruyucu Krem, Tişört (L)", href: "/products?stock=low", read_at: null },
    { ...base("dddddddd-0000-4000-8000-000000000003", 6), kind: "question", title: "2 müşteri sorusu cevap bekliyor", href: "/questions", read_at: null },
    { ...base("dddddddd-0000-4000-8000-000000000004", 30), kind: "job", title: "Feed içe aktarma tamamlandı", body: "Demo Toptan A.Ş. · 16 ürün", href: "/logs?tab=jobs", read_at: ago(29) },
  ];

  // ---- Arka plan işleri
  const jobs: Row[] = [
    { ...base("eeeeeeee-0000-4000-8000-000000000001", 2), kind: "supplier_import", title: "Feed içe aktarma · Demo Toptan A.Ş.", payload: { supplierId }, status: "done", progress: 16, total: 16, attempts: 1, max_attempts: 3, run_at: ago(2), started_at: ago(2), finished_at: ago(2), last_error: null, result: { imported: 16 } },
    { ...base("eeeeeeee-0000-4000-8000-000000000002", 26), kind: "sync_settlements", title: "Hakediş senkronu · Trendyol Mağazam", payload: { accountId }, status: "failed", progress: 0, total: null, attempts: 3, max_attempts: 3, run_at: ago(26), started_at: ago(26), finished_at: ago(26), last_error: "Trendyol 503: Service Unavailable", result: null },
  ];

  // ---- Ekip ve denetim
  const team_members: Row[] = [
    { id: "ffffffff-0000-4000-8000-000000000001", owner_id: u, member_id: "ffffffff-1111-4000-8000-000000000001", email: "operasyon@firma.example", role: "operator", status: "active", created_at: ago(200) },
    { id: "ffffffff-0000-4000-8000-000000000002", owner_id: u, member_id: null, email: "muhasebe@firma.example", role: "viewer", status: "invited", created_at: ago(20) },
  ];
  const audit_logs: Row[] = [
    { ...base("abababab-0000-4000-8000-000000000001", 1), actor_id: "ffffffff-1111-4000-8000-000000000001", actor_email: "operasyon@firma.example", action: "Sipariş durumu: Tedarikçiye verildi", entity: "order", entity_id: orders[2].id, details: null },
    { ...base("abababab-0000-4000-8000-000000000002", 5), actor_id: u, actor_email: DEMO_EMAIL, action: "Fiyat kuralı güncellendi: Trendyol genel", entity: "pricing_rule", entity_id: null, details: null },
    { ...base("abababab-0000-4000-8000-000000000003", 20), actor_id: u, actor_email: DEMO_EMAIL, action: "Ekibe davet edildi: muhasebe@firma.example (Görüntüleyici)", entity: "team", entity_id: null, details: null },
  ];
  const user_settings: Row[] = [{ id: u, user_id: u, low_stock_threshold: 3, auto_push_after_import: true, auto_best_offer: true, buybox_auto: false, buybox_step: 0.5, updated_at: ago(30) }];

  return {
    suppliers, products, marketplace_accounts, pricing_rules, category_mappings, listings, orders, order_items, sync_logs,
    returns, questions, settlements, notifications, jobs, team_members, audit_logs, user_settings,
  };
}
