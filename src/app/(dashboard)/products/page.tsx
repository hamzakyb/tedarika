import { FileSpreadsheet, Package, Search, Upload } from "lucide-react";
import { getSettings } from "@/lib/settings";
import Link from "next/link";
import { Button, Card, EmptyState, LinkButton, Tabs } from "@/components/ui";
import { num } from "@/lib/format";
import { calculatePrice, pickRule } from "@/lib/pricing";
import { requireUser } from "@/lib/supabase/server";
import type { ListingStatus, PricingRule, Product } from "@/lib/types";
import { PageHero, heroBtn } from "@/components/hero";
import { BoxStack } from "@/components/three-d";
import { ProductTable, type Row } from "./product-table";

const PAGE_SIZE = 50;

const TABS: { key: string; label: string; statuses?: string[]; tone?: "orange" | "red" }[] = [
  { key: "", label: "Tümü" },
  { key: "none", label: "Gönderilmemiş" },
  { key: "active", label: "Satışta", statuses: ["active"] },
  { key: "pending", label: "Onay bekliyor", statuses: ["submitted", "pending_approval"] },
  { key: "mapping", label: "Eşleştirme bekliyor", statuses: ["needs_mapping"], tone: "orange" },
  { key: "problem", label: "Hatalı / reddedilen", statuses: ["error", "rejected"], tone: "red" },
  { key: "passive", label: "Pasif", statuses: ["passive"] },
];

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = str("q");
  const supplier = str("supplier");
  const category = str("category");
  const listing = str("listing");
  const stock = str("stock");
  const page = Math.max(1, Number(str("page")) || 1);
  const tab = TABS.find((t) => t.key === listing) ?? TABS[0];

  const { supabase, userId } = await requireUser();
  const settings = await getSettings(supabase, userId);
  const [{ data: suppliers }, { data: accounts }, { data: rules }] = await Promise.all([
    supabase.from("suppliers").select("id, name"),
    supabase.from("marketplace_accounts").select("id, name, marketplace").eq("active", true),
    supabase.from("pricing_rules").select("*").eq("active", true),
  ]);

  // Sekme sayıları
  const counts = Object.fromEntries(
    await Promise.all(
      TABS.filter((t) => t.key).map(async (t) => {
        const base =
          t.key === "none"
            ? supabase.from("products").select("id, listings!left(id)", { count: "exact", head: true }).is("listings", null)
            : supabase.from("products").select("id, listings!inner(id)", { count: "exact", head: true }).in("listings.status", t.statuses!);
        const { count } = await base;
        return [t.key, count ?? 0] as const;
      }),
    ),
  );

  let query = supabase
    .from("products")
    .select(tab.key === "none" ? "*, listings!left(id)" : tab.statuses ? "*, listings!inner(id, status)" : "*", { count: "exact" });
  if (q) {
    const safe = q.replace(/[%,()]/g, " ");
    query = query.or(`title.ilike.%${safe}%,supplier_sku.ilike.%${safe}%,barcode.ilike.%${safe}%,brand.ilike.%${safe}%`);
  }
  if (supplier) query = query.eq("supplier_id", supplier);
  if (category) query = query.eq("category_name", category);
  if (tab.key === "none") query = query.is("listings", null);
  if (tab.statuses) query = query.in("listings.status", tab.statuses);
  if (stock === "in") query = query.gt("stock", 0);
  if (stock === "out") query = query.eq("stock", 0);
  if (stock === "low") query = query.gt("stock", 0).lte("stock", settings.low_stock_threshold);

  const { data, count, error } = await query.order("updated_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const products = (data ?? []) as unknown as Product[];

  const ids = products.map((p) => p.id);
  const { data: listingRows } = ids.length
    ? await supabase.from("listings").select("product_id, account_id, status, last_error").in("product_id", ids)
    : { data: [] };
  const accountName = (id: string) => accounts?.find((a) => a.id === id)?.name ?? "?";
  const supplierName = (id: string) => suppliers?.find((s) => s.id === id)?.name ?? "?";

  const rows: Row[] = products.map((p) => {
    const price = calculatePrice(p.cost_price, pickRule((rules ?? []) as PricingRule[], p, "trendyol"));
    return {
      id: p.id,
      title: p.title,
      image: p.images?.[0] ?? null,
      sku: p.supplier_sku,
      brand: p.brand,
      category: p.category_name,
      supplier: supplierName(p.supplier_id),
      cost: Number(p.cost_price),
      stock: p.stock,
      active: p.is_active,
      price: price.salePrice,
      profit: price.profit,
      margin: price.margin,
      variant: [p.attributes?.color, p.attributes?.size].filter(Boolean).join(" · ") || null,
      aiReady: Boolean(p.use_optimized && p.optimized_title),
      listings: (listingRows ?? [])
        .filter((l) => l.product_id === p.id)
        .map((l) => ({ account: accountName(l.account_id), status: l.status as ListingStatus, error: l.last_error })),
    };
  });

  // Katalog özeti (tüm aktif ürünler)
  const { data: catalog } = await supabase.from("products").select("cost_price, stock, supplier_id, category_name, is_active").eq("is_active", true).limit(5000);
  const cat = (catalog ?? []) as Pick<Product, "cost_price" | "stock" | "supplier_id" | "category_name" | "is_active">[];
  const inStockN = cat.filter((p) => p.stock > 0).length;
  const avgMargin = cat.length ? cat.reduce((a, p) => a + calculatePrice(p.cost_price, pickRule((rules ?? []) as PricingRule[], p, "trendyol")).margin, 0) / cat.length : 0;

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const href = (params: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ q, supplier, category, listing, stock, ...params }).filter(([, v]) => v));
    return `/products${p.size ? `?${p}` : ""}`;
  };
  const filtered = Boolean(q || supplier || category || stock);

  return (
    <>
      <PageHero
        accent="blue"
        title="Ürünler"
        description="Tedarikçilerden gelen ürünleriniz. Satış fiyatı ve kâr, fiyat kurallarınıza göre otomatik hesaplanır."
        visual={<BoxStack size={104} />}
        actions={
          <>
            <Link href="/products?listing=none" className={heroBtn.primary}>Gönderilmemişleri seç</Link>
            <a href="/api/export/products" className={heroBtn.ghost}><FileSpreadsheet aria-hidden />Excel&apos;e aktar</a>
            <Link href="/settings" className={heroBtn.ghost}><Upload aria-hidden />Excel&apos;den yükle</Link>
          </>
        }
        stats={[
          { label: "Aktif ürün", value: cat.length },
          { label: "Satışta", value: counts.active ?? 0, tone: "green" },
          { label: "Stokta", value: inStockN, tone: "blue" },
          { label: "Tükenen", value: cat.length - inStockN, tone: cat.length - inStockN ? "red" : undefined },
          { label: "Ortalama marj", value: avgMargin, format: "pct", tone: "orange" },
        ]}
      />

      <Card flush>
        <div className="px-5 pt-2">
          <Tabs
            className="border-b-0"
            items={TABS.map((t) => ({ href: href({ listing: t.key, page: "" }), label: t.label, count: t.key ? counts[t.key] : null, active: tab.key === t.key, tone: t.tone }))}
          />
        </div>
        <form className="flex flex-wrap items-center gap-2 border-y border-zinc-200 bg-zinc-50/60 px-5 py-3">
          {listing && <input type="hidden" name="listing" value={listing} />}
          {category && <input type="hidden" name="category" value={category} />}
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input name="q" defaultValue={q} placeholder="Ürün adı, stok kodu, barkod veya marka" aria-label="Ürün ara" className="h-9 w-full rounded-lg border border-zinc-300 bg-surface pl-9 pr-3 text-sm placeholder:text-zinc-400 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15" />
          </div>
          <select name="supplier" defaultValue={supplier} aria-label="Tedarikçi" className="h-9 rounded-lg border border-zinc-300 bg-surface px-2.5 text-sm">
            <option value="">Tüm tedarikçiler</option>
            {suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select name="stock" defaultValue={stock} aria-label="Stok durumu" className="h-9 rounded-lg border border-zinc-300 bg-surface px-2.5 text-sm">
            <option value="">Tüm stoklar</option>
            <option value="in">Stokta</option>
            <option value="low">Kritik stok (≤ {settings.low_stock_threshold})</option>
            <option value="out">Tükendi</option>
          </select>
          <Button type="submit" variant="secondary">Uygula</Button>
          {(filtered || listing) && <Link href="/products" className="px-2 text-sm text-zinc-500 hover:text-zinc-900">Temizle</Link>}
        </form>
        {category && (
          <div className="border-b border-zinc-200 px-5 py-2 text-sm text-zinc-600">
            Kategori: <b className="font-medium text-zinc-900">{category}</b> · <Link href={href({ category: "" })} className="text-brand-700 hover:underline">kaldır</Link>
          </div>
        )}

        {error ? (
          <EmptyState title="Ürünler yüklenemedi" description={error.message} />
        ) : rows.length ? (
          <>
            <ProductTable rows={rows} accounts={(accounts ?? []).map((a) => ({ id: a.id, name: a.name }))} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-5 py-3 text-sm text-zinc-500">
              <span>{num(count)} ürün{totalPages > 1 && ` · sayfa ${page} / ${totalPages}`} · Seçmek için kutuları işaretleyin</span>
              {totalPages > 1 && (
                <div className="flex gap-2">
                  {page > 1 && <Link className="rounded-lg border border-zinc-300 bg-surface px-3 py-1.5 text-zinc-700 hover:bg-zinc-50" href={href({ page: String(page - 1) })}>Önceki</Link>}
                  {page < totalPages && <Link className="rounded-lg border border-zinc-300 bg-surface px-3 py-1.5 text-zinc-700 hover:bg-zinc-50" href={href({ page: String(page + 1) })}>Sonraki</Link>}
                </div>
              )}
            </div>
          </>
        ) : filtered || listing ? (
          <EmptyState icon={Search} title="Bu filtreye uyan ürün yok" action={<Link href="/products" className="text-sm font-medium text-brand-700 hover:underline">Filtreleri temizle</Link>} />
        ) : (
          <EmptyState icon={Package} title="Henüz ürün yok" description="Tedarikçinizin XML feed'ini ekleyip ürünleri içe aktarın." action={<LinkButton href="/suppliers/new">Tedarikçi ekle</LinkButton>} />
        )}
      </Card>
    </>
  );
}
