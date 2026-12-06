import { BoxStack } from "@/components/three-d";
import { Eye, EyeOff, GitMerge, Info, Send } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PriceBar } from "@/components/charts";
import { Alert, Badge, Card, Checkbox, DescriptionList, EmptyState, Input, PageHeader, cx } from "@/components/ui";
import { num, relativeTime, tl } from "@/lib/format";
import { calculatePrice, calculateStock, pickRule } from "@/lib/pricing";
import { requireUser } from "@/lib/supabase/server";
import { statusTone } from "@/lib/tones";
import { LISTING_STATUS_LABEL, marketplaceLabel, type ListingStatus, type Marketplace, type PricingRule, type Product } from "@/lib/types";
import { sendProducts, toggleProduct, updateListing } from "../../actions";
import { aiAvailable } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import { pickBestOffer } from "@/lib/sync";
import { Layers, Store as StoreIcon, Trophy } from "lucide-react";
import { AiContentCard } from "./ai-content";

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("products").select("*, suppliers(name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const product = data as Product & { suppliers: { name: string } | null };
  const [{ data: listings }, { data: rules }, { data: accounts }, { data: mapping }] = await Promise.all([
    // Barkoda göre: en iyi teklif seçimiyle ilan başka tedarikçinin ürününe bağlanmış olabilir
    product.barcode ? supabase.from("listings").select("*").eq("barcode", product.barcode) : supabase.from("listings").select("*").eq("product_id", id),
    supabase.from("pricing_rules").select("*").eq("active", true),
    supabase.from("marketplace_accounts").select("id, name, marketplace").eq("active", true),
    product.category_name
      ? supabase.from("category_mappings").select("id, marketplace_category_name").eq("source_category", product.category_name).limit(1)
      : Promise.resolve({ data: [] as { id: string; marketplace_category_name: string }[] }),
  ]);
  const accountById = new Map((accounts ?? []).map((a) => [a.id, a]));
  const listedAccounts = new Set((listings ?? []).map((l) => l.account_id));
  const unlistedAccounts = (accounts ?? []).filter((a) => !listedAccounts.has(a.id));

  const mainMarketplace = ((accounts ?? [])[0]?.marketplace as Marketplace) ?? "trendyol";
  const rule = pickRule((rules ?? []) as PricingRule[], product, mainMarketplace);
  const price = calculatePrice(product.cost_price, rule);
  const sendStock = calculateStock(product.stock, rule, product.is_active);

  // Varyantlar (aynı model kodu) ve aynı barkodu satan tedarikçiler
  const ctx = await requireUser();
  const [{ data: variantsData }, { data: offersData }, { data: allSuppliers }, settings] = await Promise.all([
    product.model_code ? supabase.from("products").select("id, title, attributes, stock, cost_price, supplier_sku, is_active").eq("model_code", product.model_code).eq("supplier_id", product.supplier_id) : Promise.resolve({ data: [] }),
    product.barcode ? supabase.from("products").select("id, barcode, cost_price, stock, supplier_id, category_name, is_active, supplier_sku").eq("barcode", product.barcode) : Promise.resolve({ data: [] }),
    supabase.from("suppliers").select("id, name"),
    getSettings(supabase, ctx.userId),
  ]);
  const variants = (variantsData ?? []) as (Pick<Product, "id" | "title" | "stock" | "cost_price" | "supplier_sku" | "is_active"> & { attributes: { color?: string; size?: string } | null })[];
  const offers = (offersData ?? []) as (Pick<Product, "id" | "barcode" | "cost_price" | "stock" | "supplier_id" | "category_name" | "is_active" | "supplier_sku">)[];
  const best = offers.length > 1 ? pickBestOffer(offers.find((o) => o.id === product.id) ?? offers[0], offers) : null;
  const usedByListing = new Set((listings ?? []).map((l) => l.product_id));
  const attrs = product.attributes ?? {};

  return (
    <>
      <PageHeader
        visual={<BoxStack size={72} />}
        breadcrumbs={[{ href: "/products", label: "Ürünler" }]}
        title={product.title}
        meta={
          <>
            {product.is_active ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Satışa kapalı</Badge>}
            {attrs.color && <Badge tone="blue" dot={false}>Renk: {attrs.color}</Badge>}
            {attrs.size && <Badge tone="blue" dot={false}>Beden: {attrs.size}</Badge>}
            <span className="text-sm text-zinc-500">{product.suppliers?.name} · <span className="font-mono">{product.supplier_sku}</span> · güncellendi {relativeTime(product.updated_at)}</span>
          </>
        }
        actions={
          <ActionForm action={toggleProduct} submit={product.is_active ? <><EyeOff aria-hidden />Satışa kapat</> : <><Eye aria-hidden />Satışa aç</>} variant="secondary" inline>
            <input type="hidden" name="id" value={product.id} />
            <input type="hidden" name="active" value={String(!product.is_active)} />
          </ActionForm>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Fiyat dökümü */}
          <Card title="Fiyat ve kâr" description={<>“{rule.name}” kuralına göre · {marketplaceLabel(mainMarketplace)}</>} actions={<Link href="/pricing" className="text-sm font-medium text-brand-700 hover:underline">Kuralları düzenle</Link>}>
            <div className="grid gap-6 md:grid-cols-2">
              <dl className="space-y-2 text-sm">
                <Line label="Alış fiyatı" value={tl(product.cost_price)} />
                <Line label="Kargo" value={`+ ${tl(rule.shipping_cost)}`} muted />
                <Line label="Ek masraf" value={`+ ${tl(rule.extra_cost)}`} muted />
                <Line label="Toplam maliyet" value={tl(price.totalCost)} strong border />
                <Line label={`Komisyon (%${rule.commission_rate})`} value={`− ${tl(price.commission)}`} muted />
              </dl>
              <div className="flex flex-col justify-between gap-4 rounded-lg bg-zinc-50 p-4">
                <div>
                  <div className="text-xs font-medium text-zinc-500">Satış fiyatı</div>
                  <div className="tabular mt-1 text-3xl font-semibold tracking-tight text-zinc-900">{tl(price.salePrice)}</div>
                  {price.listPrice > price.salePrice && <div className="tabular text-sm text-zinc-400 line-through">{tl(price.listPrice)}</div>}
                </div>
                <div className="flex items-end justify-between border-t border-zinc-200 pt-3">
                  <div>
                    <div className="text-xs font-medium text-zinc-500">Net kâr</div>
                    <div className={cx("tabular text-xl font-semibold", price.profit < 0 ? "text-red-700" : "text-emerald-700")}>{tl(price.profit)}</div>
                  </div>
                  <Badge tone={price.margin >= 15 ? "green" : price.margin >= 5 ? "yellow" : "red"}>Marj %{price.margin}</Badge>
                </div>
              </div>
            </div>
            <div className="mt-6 border-t border-zinc-100 pt-5">
              <div className="mb-3 text-xs font-medium text-zinc-500">Satış fiyatı nereye gidiyor?</div>
              <PriceBar cost={Number(product.cost_price)} shipping={Number(rule.shipping_cost) + Number(rule.extra_cost)} commission={price.commission} profit={price.profit} />
            </div>
          </Card>

          <AiContentCard product={product} aiReady={aiAvailable()} />

          {/* İlanlar */}
          <Card title="Pazaryeri ilanları" flush>
            {listings?.length ? (
              <ul className="divide-y divide-zinc-100">
                {listings.map((l) => (
                  <li key={l.id} className="space-y-4 px-5 py-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-medium text-zinc-900">{accountById.get(l.account_id)?.name ?? "Hesap"}</span>
                        {l.product_id !== product.id && (
                          <Link href={`/products/${l.product_id}`} className="text-xs text-sky-700 hover:underline">
                            {allSuppliers?.find((x) => x.id === offers.find((o) => o.id === l.product_id)?.supplier_id)?.name ?? "Diğer"} teklifi üzerinden satılıyor
                          </Link>
                        )}
                        <Badge tone={statusTone(l.status as ListingStatus)}>{LISTING_STATUS_LABEL[l.status as ListingStatus]}</Badge>
                        {l.buybox_order != null && (l.buybox_order === 1
                          ? <Badge tone="green"><Trophy className="h-3 w-3" aria-hidden />Buybox sizde</Badge>
                          : <Badge tone="orange" title="Trendyol'da en düşük fiyatlı satıcı">Rakip {tl(l.buybox_price)} · {l.buybox_order}. sıradasınız</Badge>)}
                        {l.auto_price && !l.price_locked && <Badge tone="violet" title="Rekabet için otomatik fiyat">Rekabet fiyatı {tl(l.auto_price)}</Badge>}
                      </div>
                      <span className="text-sm text-zinc-500">
                        <span className="tabular font-medium text-zinc-900">{tl(l.sale_price)}</span> · stok {l.stock ?? "—"} · {relativeTime(l.last_synced_at)}
                      </span>
                    </div>
                    {l.last_error && (
                      <Alert
                        tone={l.status === "needs_mapping" ? "warning" : "danger"}
                        title={l.status === "needs_mapping" ? "Kategori eşleştirmesi gerekli" : "Pazaryeri hatası"}
                        action={l.status === "needs_mapping" && product.category_name ? (
                          <Link href={`/categories?source=${encodeURIComponent(product.category_name)}`} className="inline-flex items-center gap-1.5 text-sm font-medium underline"><GitMerge className="h-4 w-4" aria-hidden />Eşleştir</Link>
                        ) : undefined}
                      >
                        {l.last_error}
                      </Alert>
                    )}
                    <details className="group rounded-lg border border-zinc-200">
                      <summary className="cursor-pointer list-none px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                        Fiyatı elle belirle {l.price_locked && <Badge tone="violet">sabitlendi</Badge>}
                      </summary>
                      <div className="border-t border-zinc-200 p-4">
                        <ActionForm action={updateListing} submit="Kaydet" variant="secondary" size="sm">
                          <input type="hidden" name="id" value={l.id} />
                          <Checkbox name="price_locked" defaultChecked={l.price_locked} label="Bu ilanın fiyatını sabitle" help="Otomatik fiyat güncellemesi bu ilanı atlar; stok güncellenmeye devam eder." />
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="Satış fiyatı (₺)" name="sale_price" type="number" step="0.01" defaultValue={l.sale_price ?? ""} />
                            <Input label="Üstü çizili fiyat (₺)" name="list_price" type="number" step="0.01" defaultValue={l.list_price ?? ""} />
                          </div>
                        </ActionForm>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Send} title="Bu ürün henüz hiçbir pazaryerinde değil" description={!mapping?.length && product.category_name ? "Göndermeden önce kategorisini eşleştirmeniz gerekecek." : undefined} />
            )}
            {unlistedAccounts.length > 0 && (
              <div className="border-t border-zinc-100 bg-zinc-50/60 px-5 py-4">
                <ActionForm action={sendProducts} submit={<><Send aria-hidden />Gönder</>} size="sm" inline>
                  <input type="hidden" name="product_id" value={product.id} />
                  <select name="account_id" aria-label="Pazaryeri hesabı" className="h-8 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
                    {unlistedAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </ActionForm>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Görseller" description={`${product.images.length} görsel`}>
            {product.images.length ? (
              <div className="grid grid-cols-3 gap-2">
                {product.images.map((src) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="aspect-square w-full border border-zinc-200 object-cover transition hover:scale-105" />
                  </a>
                ))}
              </div>
            ) : (
              <Alert tone="warning" title="Görsel yok">Görselsiz ürün pazaryerine gönderilemez.</Alert>
            )}
          </Card>

          {variants.length > 1 && (
            <Card title="Varyantlar" icon={Layers} description={`${variants.length} varyant · model ${product.model_code}`} flush>
              <ul className="divide-y divide-zinc-100">
                {variants.map((v) => (
                  <li key={v.id}>
                    <Link href={`/products/${v.id}`} className={cx("flex items-center gap-3 px-5 py-3 text-sm transition hover:bg-zinc-50", v.id === product.id && "bg-brand-50/60")}>
                      <span className="flex gap-1">
                        {v.attributes?.color && <Badge dot={false}>{v.attributes.color}</Badge>}
                        <Badge tone="blue" dot={false}>{v.attributes?.size ?? v.supplier_sku}</Badge>
                      </span>
                      <span className="ml-auto tabular text-zinc-500">{tl(v.cost_price)}</span>
                      <span className={cx("tabular w-14 text-right", v.stock === 0 ? "text-red-600" : "text-zinc-900")}>{v.stock === 0 ? "Tükendi" : `${v.stock} adet`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="border-t border-zinc-100 px-5 py-2.5 text-xs text-zinc-500">Aynı model kodundaki ürünler Trendyol&apos;da tek ilan altında beden/renk seçeneği olarak görünür.</p>
            </Card>
          )}

          {offers.length > 1 && (
            <Card title="Tedarikçi teklifleri" icon={StoreIcon} description={settings.auto_best_offer ? "Otomatik seçim açık: stokta olan en ucuz teklif kullanılır" : "Otomatik seçim kapalı (Ayarlar)"} flush>
              <ul className="divide-y divide-zinc-100">
                {[...offers].sort((a, b) => Number(a.cost_price) - Number(b.cost_price)).map((o) => (
                  <li key={o.id}>
                    <Link href={`/products/${o.id}`} className={cx("flex items-center gap-3 px-5 py-3 text-sm transition hover:bg-zinc-50", o.id === product.id && "bg-zinc-50")}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-zinc-900">{allSuppliers?.find((x) => x.id === o.supplier_id)?.name ?? "?"}</span>
                        <span className="block text-xs text-zinc-500">{o.stock > 0 && o.is_active ? `${o.stock} stok` : "Stokta yok"}{usedByListing.has(o.id) && " · ilanda kullanılıyor"}</span>
                      </span>
                      {best?.id === o.id && <Badge tone="green"><Trophy className="h-3 w-3" aria-hidden />En iyi</Badge>}
                      <span className="tabular font-semibold text-zinc-900">{tl(o.cost_price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Stok">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs font-medium text-zinc-500">Tedarikçide</div>
                <div className="tabular mt-1 text-xl font-semibold text-zinc-900">{num(product.stock)}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500">Pazaryerine giden</div>
                <div className={cx("tabular mt-1 text-xl font-semibold", sendStock === 0 ? "text-red-700" : "text-zinc-900")}>{num(sendStock)}</div>
              </div>
            </div>
            {(rule.stock_buffer > 0 || rule.min_stock > 1) && (
              <p className="mt-3 flex gap-2 text-xs text-zinc-500"><Info className="h-4 w-4 shrink-0" aria-hidden />{rule.stock_buffer} adet tampon düşülür; {rule.min_stock} adedin altında 0 gönderilir.</p>
            )}
          </Card>

          <Card title="Ürün bilgileri">
            <DescriptionList
              items={[
                ["Marka", product.brand ?? "—"],
                ["Barkod", <span key="b" className="font-mono text-xs">{product.barcode ?? "—"}</span>],
                ["KDV", `%${product.vat_rate}`],
                ["Desi", product.desi ?? "—"],
                [
                  "Kategori",
                  product.category_name ? (
                    <span key="c" className="block">
                      {product.category_name}
                      <span className="mt-1 block">
                        {mapping?.length ? <Badge tone="green">Eşleştirildi</Badge> : <Link href={`/categories?source=${encodeURIComponent(product.category_name)}`}><Badge tone="orange">Eşleştir →</Badge></Link>}
                      </span>
                    </span>
                  ) : "—",
                ],
                ["Model kodu", product.model_code ?? "—"],
              ]}
            />
            {product.description && (
              <details className="mt-5 border-t border-zinc-100 pt-4 text-sm">
                <summary className="cursor-pointer font-medium text-zinc-700">Açıklama</summary>
                <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap text-zinc-600">{product.description.replace(/<[^>]+>/g, " ").trim()}</p>
              </details>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Line({ label, value, muted, strong, border }: { label: string; value: string; muted?: boolean; strong?: boolean; border?: boolean }) {
  return (
    <div className={cx("flex justify-between", border && "border-t border-zinc-200 pt-2")}>
      <dt className={muted ? "text-zinc-500" : "text-zinc-700"}>{label}</dt>
      <dd className={cx("tabular", strong ? "font-semibold text-zinc-900" : muted ? "text-zinc-500" : "text-zinc-900")}>{value}</dd>
    </div>
  );
}
