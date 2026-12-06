import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type SearchHit = {
  type: "page" | "product" | "order" | "supplier";
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  image?: string | null;
};

const PAGES: { title: string; href: string; keywords: string }[] = [
  { title: "Genel Bakış", href: "/", keywords: "genel bakis dashboard ana sayfa ozet" },
  { title: "Siparişler", href: "/orders", keywords: "siparis order" },
  { title: "Tedarikçiye verilecek siparişler", href: "/orders?supplier_status=pending", keywords: "bekleyen tedarikci siparis" },
  { title: "Ürünler", href: "/products", keywords: "urun katalog product" },
  { title: "Hatalı / reddedilen ilanlar", href: "/products?listing=problem", keywords: "hata red sorun ilan" },
  { title: "Tedarikçiler", href: "/suppliers", keywords: "tedarikci feed xml supplier" },
  { title: "Kategori Eşleştirme", href: "/categories", keywords: "kategori eslestirme" },
  { title: "Fiyat Kuralları", href: "/pricing", keywords: "fiyat kural komisyon kar pricing" },
  { title: "Pazaryerleri", href: "/marketplaces", keywords: "pazaryeri trendyol hepsiburada n11 hesap" },
  { title: "İşlem Kayıtları", href: "/logs", keywords: "islem kayit log gecmis is kuyruk" },
  { title: "İadeler", href: "/returns", keywords: "iade iptal claim" },
  { title: "Müşteri Soruları", href: "/questions", keywords: "soru cevap musteri" },
  { title: "Raporlar", href: "/reports", keywords: "rapor kar ciro hakedis excel" },
  { title: "Ekip", href: "/team", keywords: "ekip uye rol yetki davet" },
  { title: "Ayarlar", href: "/settings", keywords: "ayar otomasyon stok bildirim" },
];

const fold = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c");

export async function searchAll(db: SupabaseClient, query: string, limit = 5): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const safe = q.replace(/[%,()]/g, " ");
  const f = fold(q);

  const [products, orders, suppliers] = await Promise.all([
    db.from("products").select("id, title, supplier_sku, brand, images, cost_price").or(`title.ilike.%${safe}%,supplier_sku.ilike.%${safe}%,barcode.ilike.%${safe}%,brand.ilike.%${safe}%`).limit(limit),
    db.from("orders").select("id, order_number, customer_name, total_amount").or(`order_number.ilike.%${safe}%,customer_name.ilike.%${safe}%`).order("order_date", { ascending: false }).limit(limit),
    db.from("suppliers").select("id, name, feed_format").ilike("name", `%${safe}%`).limit(Math.min(limit, 5)),
  ]);

  const tl = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n);
  return [
    ...PAGES.filter((p) => fold(p.title).includes(f) || p.keywords.includes(f)).slice(0, 3).map((p) => ({ type: "page" as const, id: p.href, title: p.title, href: p.href })),
    ...(orders.data ?? []).map((o) => ({ type: "order" as const, id: o.id, title: `#${o.order_number}`, subtitle: `${o.customer_name ?? ""} · ${tl(Number(o.total_amount))}`, href: `/orders/${o.id}` })),
    ...(products.data ?? []).map((p) => ({ type: "product" as const, id: p.id, title: p.title, subtitle: [p.supplier_sku, p.brand].filter(Boolean).join(" · "), href: `/products/${p.id}`, image: p.images?.[0] ?? null })),
    ...(suppliers.data ?? []).map((s) => ({ type: "supplier" as const, id: s.id, title: s.name, subtitle: `${String(s.feed_format).toUpperCase()} feed`, href: `/suppliers/${s.id}` })),
  ];
}
