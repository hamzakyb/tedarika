import { csvResponse, toCsv } from "@/lib/csv";
import { calculatePrice, pickRule } from "@/lib/pricing";
import { requireUser } from "@/lib/supabase/server";
import type { PricingRule, Product } from "@/lib/types";

/** Ürünleri ve ilanları Excel'de düzenlenebilir CSV olarak indirir (içe aktarma ile aynı sütunlar). */
export async function GET() {
  const { supabase } = await requireUser();
  const [{ data: products }, { data: listings }, { data: rules }, { data: suppliers }] = await Promise.all([
    supabase.from("products").select("*").limit(20000),
    supabase.from("listings").select("product_id, sale_price, list_price, price_locked, status, stock"),
    supabase.from("pricing_rules").select("*").eq("active", true),
    supabase.from("suppliers").select("id, name"),
  ]);
  const supplier = (id: string) => suppliers?.find((s) => s.id === id)?.name ?? "";
  const rows: (string | number | boolean | null)[][] = [
    ["barkod", "stok_kodu", "baslik", "tedarikci", "kategori", "alis_fiyati", "tedarikci_stogu", "aktif", "hesaplanan_fiyat", "satis_fiyati", "ustu_cizili_fiyat", "sabit_fiyat", "ilan_durumu"],
  ];
  for (const p of (products ?? []) as Product[]) {
    const l = listings?.find((x) => x.product_id === p.id);
    const calc = calculatePrice(p.cost_price, pickRule((rules ?? []) as PricingRule[], p, "trendyol"));
    rows.push([p.barcode, p.supplier_sku, p.title, supplier(p.supplier_id), p.category_name, Number(p.cost_price), p.stock, p.is_active, calc.salePrice, l?.sale_price ?? null, l?.list_price ?? null, l ? Boolean(l.price_locked) : null, l?.status ?? "gönderilmedi"]);
  }
  return csvResponse(`urunler-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
}
