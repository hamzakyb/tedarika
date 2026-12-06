import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  GitMerge,
  MessageCircleQuestion,
  Package,
  PackageMinus,
  Undo2,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { RankedBars, SegmentedBar, Sparkline, TrendChart, type DayPoint } from "@/components/charts";
import { ParcelBox, Tilt } from "@/components/three-d";
import { Badge, Card, EmptyState, PageHeader, Progress, Stat } from "@/components/ui";
import { ORDER_STATUS_SERIES } from "@/lib/chart-colors";
import { daysAgoIso, istanbulDayKey, istanbulTodayStartIso, lastDays, relativeTime, tl } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/supabase/server";
import { LOG_STATUS_LABEL, logTone, marketplaceStatusTone, supplierTone } from "@/lib/tones";
import { LOG_KIND_LABEL, MARKETPLACE_STATUS_LABEL, SUPPLIER_STATUS_LABEL, type SupplierOrderStatus } from "@/lib/types";
import { syncEverything } from "./actions";

const INVALID = ["Cancelled", "UnSupplied", "Returned"];

function greeting() {
  const h = new Date(Date.now() + 3 * 3600_000).getUTCHours();
  return h < 6 ? "İyi geceler" : h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar";
}

export default async function DashboardPage() {
  const { supabase, userId } = await requireUser();
  const since30 = daysAgoIso(30);
  const todayStart = istanbulTodayStartIso();

  const listingCount = (status: string[]) => supabase.from("listings").select("id", { count: "exact", head: true }).in("status", status);
  const [pendingOrders, problemListings, approvalListings, activeListings, mappingListings, passiveListings, orders30, recentOrders, logs, accounts, suppliers, rules, cats, maps, anyListing, items30] =
    await Promise.all([
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("supplier_status", "pending").not("marketplace_status", "in", `(${INVALID.join(",")})`),
      listingCount(["error", "rejected"]),
      listingCount(["submitted", "pending_approval"]),
      listingCount(["active"]),
      listingCount(["needs_mapping"]),
      listingCount(["passive"]),
      supabase.from("orders").select("total_amount, estimated_profit, marketplace_status, supplier_status, order_date").gte("order_date", since30).limit(5000),
      supabase.from("orders").select("id, order_number, customer_name, total_amount, order_date, supplier_status, marketplace_status").order("order_date", { ascending: false }).limit(6),
      supabase.from("sync_logs").select("*").order("created_at", { ascending: false }).limit(6),
      supabase.from("marketplace_accounts").select("id", { count: "exact", head: true }),
      supabase.from("suppliers").select("id, last_synced_at", { count: "exact" }),
      supabase.from("pricing_rules").select("id", { count: "exact", head: true }),
      supabase.from("product_category_counts").select("category_name").limit(2000),
      supabase.from("category_mappings").select("source_category"),
      supabase.from("listings").select("id", { count: "exact", head: true }),
      supabase
        .from("order_items")
        .select("product_id, title, quantity, unit_price, unit_cost, orders!inner(order_date, marketplace_status)")
        .gte("orders.order_date", since30)
        .limit(5000),
    ]);

  const settings = await getSettings(supabase, userId);
  const [waitingQ, pendingR, lowStock] = await Promise.all([
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("status", "WAITING_FOR_ANSWER"),
    supabase.from("returns").select("id", { count: "exact", head: true }).eq("supplier_status", "pending"),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true).gt("stock", 0).lte("stock", settings.low_stock_threshold),
  ]);
  const all30 = orders30.data ?? [];
  const valid = all30.filter((o) => !INVALID.includes(o.marketplace_status ?? ""));
  const revenue = valid.reduce((a, o) => a + Number(o.total_amount), 0);
  const profit = valid.reduce((a, o) => a + Number(o.estimated_profit ?? 0), 0);
  const todayCount = valid.filter((o) => o.order_date && o.order_date >= todayStart).length;
  const mapped = new Set((maps.data ?? []).map((m) => m.source_category));
  const unmapped = (cats.data ?? []).filter((c) => !mapped.has(c.category_name)).length;

  const days: DayPoint[] = lastDays(14).map((d) => ({ ...d, revenue: 0, orders: 0, profit: 0 }));
  for (const o of valid) {
    if (!o.order_date) continue;
    const day = days.find((d) => d.key === istanbulDayKey(o.order_date));
    if (day) {
      day.revenue += Number(o.total_amount);
      day.profit += Number(o.estimated_profit ?? 0);
      day.orders++;
    }
  }

  // Sipariş durumu dağılımı (30 gün)
  const statusCount = (s: string) => all30.filter((o) => !INVALID.includes(o.marketplace_status ?? "") && o.supplier_status === s).length;
  const otherCount = all30.filter((o) => INVALID.includes(o.marketplace_status ?? "") || ["cancelled", "problem"].includes(o.supplier_status)).length;
  const statusParts = [
    { key: "pending", label: "Tedarikçiye verilecek", value: statusCount("pending"), color: ORDER_STATUS_SERIES.pending.css, ink: ORDER_STATUS_SERIES.pending.ink },
    { key: "ordered", label: "Tedarikçiye verildi", value: statusCount("ordered"), color: ORDER_STATUS_SERIES.ordered.css, ink: ORDER_STATUS_SERIES.ordered.ink },
    { key: "shipped", label: "Kargoda", value: statusCount("shipped"), color: ORDER_STATUS_SERIES.shipped.css, ink: ORDER_STATUS_SERIES.shipped.ink },
    { key: "delivered", label: "Teslim edildi", value: statusCount("delivered"), color: ORDER_STATUS_SERIES.delivered.css, ink: ORDER_STATUS_SERIES.delivered.ink },
    { key: "other", label: "İptal / sorunlu", value: otherCount, color: ORDER_STATUS_SERIES.other.css, ink: ORDER_STATUS_SERIES.other.ink },
  ];

  // En çok kazandıran ürünler (30 gün)
  type Item = { product_id: string | null; title: string; quantity: number; unit_price: number; orders: { marketplace_status: string | null } | null };
  const byProduct = new Map<string, { label: string; revenue: number; qty: number; href?: string }>();
  for (const it of (items30.data ?? []) as unknown as Item[]) {
    if (!it.orders || INVALID.includes(it.orders.marketplace_status ?? "")) continue;
    const key = it.product_id ?? it.title;
    const e = byProduct.get(key) ?? { label: it.title, revenue: 0, qty: 0, href: it.product_id ? `/products/${it.product_id}` : undefined };
    e.revenue += Number(it.unit_price) * it.quantity;
    e.qty += it.quantity;
    byProduct.set(key, e);
  }
  const topProducts = [...byProduct.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5)
    .map(([key, v]) => ({ key, label: v.label, value: v.revenue, sub: `${v.qty} adet satıldı`, href: v.href }));

  const listingItems = [
    { key: "active", label: "Satışta", value: activeListings.count ?? 0, href: "/products?listing=active" },
    { key: "pending", label: "Onay bekliyor", value: approvalListings.count ?? 0, href: "/products?listing=pending" },
    { key: "mapping", label: "Eşleştirme bekliyor", value: mappingListings.count ?? 0, href: "/products?listing=mapping" },
    { key: "problem", label: "Hatalı / reddedilen", value: problemListings.count ?? 0, href: "/products?listing=problem" },
    { key: "passive", label: "Pasif", value: passiveListings.count ?? 0, href: "/products?listing=passive" },
  ].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);

  const todo = [
    { n: pendingOrders.count ?? 0, icon: ShoppingBag, title: "sipariş tedarikçiye verilmeyi bekliyor", hint: "Müşteri bekliyor — en öncelikli iş", href: "/orders?supplier_status=pending", cta: "Siparişlere git", tone: "orange" as const },
    { n: waitingQ.count ?? 0, icon: MessageCircleQuestion, title: "müşteri sorusu cevap bekliyor", hint: "Hızlı cevap satışı artırır — yapay zekâ önerebilir", href: "/questions", cta: "Cevapla", tone: "orange" as const },
    { n: pendingR.count ?? 0, icon: Undo2, title: "iade talebi işlem bekliyor", hint: "Tedarikçiye bildirip süreci başlatın", href: "/returns?status=pending", cta: "İadeler", tone: "red" as const },
    { n: lowStock.count ?? 0, icon: PackageMinus, title: "ürün kritik stokta", hint: `Tedarikçide ${settings.low_stock_threshold} adet veya daha az kaldı`, href: "/products?stock=low", cta: "Gör", tone: "orange" as const },
    { n: problemListings.count ?? 0, icon: AlertTriangle, title: "ilan hata verdi veya reddedildi", hint: "Sebebi ürün sayfasında yazıyor", href: "/products?listing=problem", cta: "İncele", tone: "red" as const },
    { n: unmapped, icon: GitMerge, title: "kategori henüz eşleştirilmedi", hint: "Bu kategorilerdeki ürünler gönderilemez", href: "/categories", cta: "Eşleştir", tone: "orange" as const },
    { n: approvalListings.count ?? 0, icon: Clock, title: "ilan pazaryeri onayında", hint: "Onay durumu otomatik kontrol edilir", href: "/products?listing=pending", cta: "Gör", tone: "gray" as const },
  ].filter((t) => t.n > 0);

  const setup = [
    { done: (accounts.count ?? 0) > 0, label: "Pazaryeri hesabını bağla", href: "/marketplaces/new" },
    { done: (suppliers.count ?? 0) > 0, label: "Tedarikçi feed'ini ekle", href: "/suppliers/new" },
    { done: (suppliers.data ?? []).some((s) => s.last_synced_at), label: "Ürünleri içe aktar", href: "/suppliers" },
    { done: (rules.count ?? 0) > 0, label: "Fiyat kuralını tanımla", href: "/pricing" },
    { done: mapped.size > 0, label: "Kategorileri eşleştir", href: "/categories" },
    { done: (anyListing.count ?? 0) > 0, label: "İlk ürünleri pazaryerine gönder", href: "/products?listing=none" },
  ];
  const setupDone = setup.filter((s) => s.done).length;
  const pendingN = pendingOrders.count ?? 0;

  return (
    <>
      <PageHeader back={false} title="Genel Bakış" description="Bekleyen işleriniz ve son 30 günün özeti" actions={<ActionForm action={syncEverything} submit={<><RefreshCw aria-hidden />Şimdi senkronize et</>} variant="secondary" inline />} />

      {/* Karşılama bandı — 3D kargo kutusu */}
      <section className="animate-enter relative mb-8 overflow-hidden rounded-2xl bg-[radial-gradient(120%_140%_at_100%_0%,#7c2d12_0%,#1c1917_45%,#0c0a09_100%)] px-6 py-7 text-white shadow-lg sm:px-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-orange-500/20 blur-3xl" aria-hidden />
        <div className="relative flex items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-sm text-orange-200/80">{greeting()}</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-balance">
              {pendingN > 0 ? <>Tedarikçiye iletilecek <span className="text-orange-300">{pendingN} sipariş</span> var.</> : "Bekleyen siparişiniz yok, her şey yolunda."}
            </h2>
            <p className="mt-2 text-sm text-[#d4d4d8]">
              Son 30 günde <b className="text-white">{valid.length}</b> sipariş, <b className="text-white">{tl(revenue)}</b> ciro ve <b className="text-emerald-300">{tl(profit)}</b> tahmini kâr.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={pendingN ? "/orders?supplier_status=pending" : "/orders"} className="inline-flex h-9 items-center gap-2 rounded-lg bg-orange-500 px-4 text-sm font-medium text-white shadow transition hover:bg-orange-400">
                Siparişleri aç <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/products?listing=none" className="inline-flex h-9 items-center rounded-lg bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-white/15 transition hover:bg-white/15">Ürün gönder</Link>
            </div>
          </div>
          <ParcelBox size={96} className="mr-6 hidden shrink-0 sm:block" />
        </div>
      </section>

      {setupDone < setup.length && (
        <Card title="Kurulumu tamamlayın" description={`${setupDone} / ${setup.length} adım tamamlandı`} className="mb-6">
          <Progress value={setupDone} max={setup.length} label="Kurulum ilerlemesi" />
          <ol className="stagger mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {setup.map((s, i) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center gap-3 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-sm">
                  {s.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Tamamlandı" /> : <Circle className="h-5 w-5 shrink-0 text-zinc-300" aria-label="Bekliyor" />}
                  <span className={s.done ? "text-zinc-400 line-through" : "font-medium text-zinc-800"}>{i + 1}. {s.label}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* 1. Yapılacaklar */}
      <section aria-labelledby="todo" className="mb-8">
        <h2 id="todo" className="mb-3 text-sm font-semibold text-zinc-900">Yapılacaklar</h2>
        {todo.length ? (
          <div className="stagger grid gap-3 lg:grid-cols-2">
            {todo.map((t) => (
              <Tilt key={t.href} max={4}>
                <Link href={t.href} className="card-spot group relative flex h-full items-center gap-4 overflow-hidden rounded-xl border border-zinc-200/80 bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-zinc-300 hover:shadow-md">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${t.tone === "red" ? "bg-red-50 text-red-600" : t.tone === "orange" ? "bg-brand-50 text-brand-600" : "bg-zinc-100 text-zinc-500"}`}>
                    <t.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-zinc-900"><b className="tabular text-base font-semibold">{t.n}</b> {t.title}</span>
                    <span className="block text-xs text-zinc-500">{t.hint}</span>
                  </span>
                  <span className="flex items-center gap-1 text-sm font-medium text-zinc-500 group-hover:text-zinc-900">
                    <span className="hidden sm:inline">{t.cta}</span><ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              </Tilt>
            ))}
          </div>
        ) : (
          <div className="animate-enter flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden /> Bekleyen iş yok. Her şey yolunda.
          </div>
        )}
      </section>

      {/* 2. Göstergeler */}
      <section aria-label="Göstergeler" className="stagger mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Bugünkü sipariş" count={{ value: todayCount }} icon={ShoppingBag} href="/orders" chart={<Sparkline values={days.map((d) => d.orders)} label="Son 14 gün sipariş sayısı" />} sub="Son 14 gün trendi" />
        <Stat label="Ciro · 30 gün" count={{ value: revenue, format: "tl" }} icon={Wallet} chart={<Sparkline values={days.map((d) => d.revenue)} label="Son 14 gün ciro" />} sub={`${valid.length} sipariş paketi`} />
        <Stat label="Tahmini kâr · 30 gün" count={{ value: profit, format: "tl" }} tone={profit >= 0 ? "green" : "red"} icon={TrendingUp} chart={<Sparkline values={days.map((d) => d.profit)} label="Son 14 gün kâr" />} sub={revenue > 0 ? `Kâr marjı %${Math.round((profit / revenue) * 100)}` : "Komisyon ve maliyet düşülmüş"} />
        <Stat label="Satıştaki ilan" count={{ value: activeListings.count ?? 0 }} icon={Package} href="/products?listing=active" sub={`${approvalListings.count ?? 0} onay bekliyor`} />
      </section>

      {/* 3. Trend + son siparişler */}
      <div className="grid gap-6 xl:grid-cols-5">
        <Card title="Günlük performans" description="Son 14 gün · iptal ve iadeler hariç · çubukların üzerine gelin" className="xl:col-span-3">
          <TrendChart data={days} />
        </Card>

        <Card title="Son siparişler" className="xl:col-span-2" flush actions={<Link href="/orders" className="text-sm font-medium text-brand-700 hover:underline">Tümü</Link>}>
          {recentOrders.data?.length ? (
            <ul className="stagger divide-y divide-zinc-100">
              {recentOrders.data.map((o) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-zinc-50">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold uppercase text-zinc-600">{(o.customer_name || "?").split(" ").map((p: string) => p[0]).slice(0, 2).join("")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-zinc-900">{o.customer_name || "—"}</span>
                      <span className="block text-xs text-zinc-500">#{o.order_number} · {relativeTime(o.order_date)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="tabular text-sm font-medium text-zinc-900">{tl(o.total_amount)}</span>
                      {INVALID.includes(o.marketplace_status ?? "") ? (
                        <Badge tone={marketplaceStatusTone(o.marketplace_status)}>{MARKETPLACE_STATUS_LABEL[o.marketplace_status ?? ""] ?? o.marketplace_status}</Badge>
                      ) : (
                        <Badge tone={supplierTone(o.supplier_status as SupplierOrderStatus)}>{SUPPLIER_STATUS_LABEL[o.supplier_status as SupplierOrderStatus]}</Badge>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={ShoppingBag} title="Henüz sipariş yok" description="Siparişler pazaryerinden otomatik çekilir." />
          )}
        </Card>
      </div>

      {/* 4. Dağılımlar */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Sipariş durumları" description="Son 30 gün · tedarik süreci">
          <SegmentedBar parts={statusParts} totalLabel="Sipariş durumları" />
        </Card>
        <Card title="En çok kazandıran ürünler" description="Son 30 gün · ciroya göre">
          <RankedBars items={topProducts} format="tl" empty="Bu dönemde satış yok" />
        </Card>
        <Card title="İlan durumu" description="Tüm pazaryeri ilanlarınız">
          <RankedBars items={listingItems} color="var(--series-blue)" empty="Henüz ilan yok" />
        </Card>
      </div>

      {/* 5. Son işlemler */}
      <Card title="Son işlemler" description="Otomatik ve elle çalıştırılan senkronizasyonlar" className="mt-6" flush actions={<Link href="/logs" className="text-sm font-medium text-brand-700 hover:underline">Tümü</Link>}>
        {logs.data?.length ? (
          <ul className="stagger divide-y divide-zinc-100">
            {logs.data.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                <Badge tone={logTone(l.status)}>{LOG_STATUS_LABEL[l.status]}</Badge>
                <span className="w-36 shrink-0 font-medium text-zinc-800">{LOG_KIND_LABEL[l.kind] ?? l.kind}</span>
                <span className="min-w-0 flex-1 text-zinc-600">{l.message}</span>
                <span className="text-xs text-zinc-400">{relativeTime(l.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Henüz işlem yok" />
        )}
      </Card>
    </>
  );
}
