import { Download, FileSpreadsheet, Scale } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { RankedBars, TrendChart, type DayPoint } from "@/components/charts";
import { PageHero, heroBtn } from "@/components/hero";
import { IsoBars } from "@/components/three-d";
import { Alert, Badge, Card, EmptyState, TBody, THead, Table, Td, Th, cx } from "@/components/ui";
import { daysAgoIso, istanbulDayKey, lastDays, num, tl } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { startJob } from "../feature-actions";

const INVALID = ["Cancelled", "UnSupplied", "Returned"];
const RANGES = [7, 30, 90];

type Item = { product_id: string | null; title: string; quantity: number; unit_price: number; unit_cost: number | null; order_id: string };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const { supabase } = await requireUser();
  const since = daysAgoIso(days);

  const [{ data: ordersData }, { data: accounts }] = await Promise.all([
    supabase.from("orders").select("id, order_number, order_date, total_amount, total_cost, estimated_profit, marketplace_status").gte("order_date", since).limit(10000),
    supabase.from("marketplace_accounts").select("id").eq("active", true).eq("marketplace", "trendyol"),
  ]);
  const orders = (ordersData ?? []).filter((o) => !INVALID.includes(o.marketplace_status ?? ""));
  const orderIds = orders.map((o) => o.id);
  const items: Item[] = [];
  for (let i = 0; i < orderIds.length; i += 200) {
    const { data } = await supabase.from("order_items").select("product_id, title, quantity, unit_price, unit_cost, order_id").in("order_id", orderIds.slice(i, i + 200));
    items.push(...((data ?? []) as Item[]));
  }
  const productIds = [...new Set(items.map((i) => i.product_id).filter(Boolean))] as string[];
  const { data: prods } = productIds.length ? await supabase.from("products").select("id, category_name, supplier_id, title").in("id", productIds) : { data: [] };
  const { data: suppliers } = await supabase.from("suppliers").select("id, name");
  const numbers = orders.map((o) => o.order_number);
  const { data: settlementsData } = numbers.length ? await supabase.from("settlements").select("order_number, commission_amount, seller_revenue, transaction_type").in("order_number", numbers.slice(0, 1000)) : { data: [] };
  const settlements = (settlementsData ?? []).filter((x) => x.transaction_type === "Sale");

  // ---- Toplamlar
  const revenue = orders.reduce((a, o) => a + Number(o.total_amount), 0);
  const estProfit = orders.reduce((a, o) => a + Number(o.estimated_profit ?? 0), 0);
  const avgBasket = orders.length ? revenue / orders.length : 0;

  // ---- Günlük trend (en fazla 30 gün göster)
  const shown = Math.min(days, 30);
  const daysData: DayPoint[] = lastDays(shown).map((d) => ({ ...d, revenue: 0, orders: 0, profit: 0 }));
  for (const o of orders) {
    const d = o.order_date && daysData.find((x) => x.key === istanbulDayKey(o.order_date));
    if (d) {
      d.revenue += Number(o.total_amount);
      d.profit += Number(o.estimated_profit ?? 0);
      d.orders++;
    }
  }

  // ---- Kırılımlar (satır bazında tahmini kâr: ciro − alış; komisyon/kargo sipariş seviyesinde)
  const orderShare = new Map(orders.map((o) => [o.id, { profit: Number(o.estimated_profit ?? 0), revenue: Number(o.total_amount) }]));
  const lineProfit = (i: Item) => {
    const o = orderShare.get(i.order_id);
    const lineRev = Number(i.unit_price) * i.quantity;
    return o && o.revenue > 0 ? (o.profit * lineRev) / o.revenue : 0;
  };
  const group = (keyOf: (i: Item) => string | null, labelOf: (k: string) => string) => {
    const m = new Map<string, { revenue: number; profit: number; qty: number }>();
    for (const i of items) {
      const k = keyOf(i);
      if (!k) continue;
      const e = m.get(k) ?? { revenue: 0, profit: 0, qty: 0 };
      e.revenue += Number(i.unit_price) * i.quantity;
      e.profit += lineProfit(i);
      e.qty += i.quantity;
      m.set(k, e);
    }
    return [...m.entries()].map(([k, v]) => ({ key: k, label: labelOf(k), ...v })).sort((a, b) => b.profit - a.profit);
  };
  const prod = (id: string | null) => prods?.find((p) => p.id === id);
  const byCategory = group((i) => prod(i.product_id)?.category_name ?? null, (k) => k.split(" > ").slice(-2).join(" › "));
  const bySupplier = group((i) => prod(i.product_id)?.supplier_id ?? null, (k) => suppliers?.find((s) => s.id === k)?.name ?? "?");
  const byProduct = group((i) => i.product_id ?? i.title, (k) => prod(k)?.title ?? k);

  // ---- Hakediş mutabakatı
  const recon = orders
    .map((o) => {
      const st = settlements.filter((x) => x.order_number === o.order_number);
      if (!st.length) return null;
      const actualComm = st.reduce((a, x) => a + Number(x.commission_amount ?? 0), 0);
      const revenueNet = st.reduce((a, x) => a + Number(x.seller_revenue ?? 0), 0);
      const estComm = Number(o.total_amount) - Number(o.total_cost ?? 0) - Number(o.estimated_profit ?? 0);
      const realProfit = o.total_cost != null ? revenueNet - Number(o.total_cost) : null;
      return { o, actualComm, estComm, realProfit, diff: actualComm - estComm };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const realProfitTotal = recon.reduce((a, r) => a + (r.realProfit ?? 0), 0);
  const commDiff = recon.reduce((a, r) => a + r.diff, 0);

  return (
    <>
      <PageHero
        accent="emerald"
        title="Raporlar"
        description="Ciro ve kârınızı kategori, tedarikçi ve ürün bazında görün; tahmini komisyonu Trendyol hakedişiyle karşılaştırın."
        visual={<IsoBars size={110} />}
        actions={
          <>
            <div className="flex rounded-lg bg-white/10 p-0.5 ring-1 ring-white/15">
              {RANGES.map((r) => (
                <Link key={r} href={`/reports?days=${r}`} className={cx("rounded-md px-3 py-1.5 text-sm", r === days ? "bg-white font-medium text-[#18181b]" : "text-white/75 hover:bg-white/10")}>Son {r} gün</Link>
              ))}
            </div>
            <a href={`/api/export/report?days=${days}`} className={heroBtn.ghost}><FileSpreadsheet aria-hidden />Excel&apos;e aktar</a>
          </>
        }
        stats={[
          { label: "Ciro", value: revenue, format: "tl" },
          { label: "Tahmini kâr", value: estProfit, format: "tl", tone: estProfit >= 0 ? "green" : "red" },
          { label: "Gerçekleşen kâr*", value: realProfitTotal, format: "tl", tone: "blue" },
          { label: "Sipariş", value: orders.length },
          { label: "Ortalama sepet", value: avgBasket, format: "tl", tone: "orange" },
        ]}
      />

      <Card title="Günlük performans" description={`Son ${shown} gün${days > 30 ? " (grafik en fazla 30 gün gösterir; toplamlar seçili dönemin tamamıdır)" : ""}`} className="mb-6">
        <TrendChart data={daysData} />
      </Card>

      <div className="stagger mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="Kategorilere göre kâr" description={`Son ${days} gün`}>
          <RankedBars items={byCategory.slice(0, 6).map((x) => ({ key: x.key, label: x.label, value: Math.round(x.profit), sub: `Ciro ${tl(x.revenue)} · ${x.qty} adet` }))} format="tl" color="var(--series-green)" empty="Bu dönemde satış yok" />
        </Card>
        <Card title="Tedarikçilere göre kâr" description={`Son ${days} gün`}>
          <RankedBars items={bySupplier.slice(0, 6).map((x) => ({ key: x.key, label: x.label, value: Math.round(x.profit), sub: `Ciro ${tl(x.revenue)}`, href: `/suppliers/${x.key}` }))} format="tl" color="var(--series-blue)" empty="Bu dönemde satış yok" />
        </Card>
        <Card title="En kârlı ürünler" description={`Son ${days} gün`}>
          <RankedBars items={byProduct.slice(0, 6).map((x) => ({ key: x.key, label: x.label, value: Math.round(x.profit), sub: `${x.qty} adet`, href: prod(x.key) ? `/products/${x.key}` : undefined }))} format="tl" empty="Bu dönemde satış yok" />
        </Card>
      </div>

      <Card
        title="Hakediş mutabakatı"
        icon={Scale}
        description="Tahmini komisyon ile Trendyol'un gerçekte kestiği komisyonun karşılaştırması"
        className="mb-6"
        flush
        actions={
          accounts?.[0] && (
            <ActionForm action={startJob} submit={<><Download aria-hidden />Hakedişleri çek</>} variant="secondary" size="sm" inline>
              <input type="hidden" name="kind" value="sync_settlements" />
              <input type="hidden" name="accountId" value={accounts[0].id} />
              <input type="hidden" name="days" value={String(days)} />
            </ActionForm>
          )
        }
      >
        {recon.length ? (
          <>
            <div className="px-5 pt-4">
              <Alert tone={Math.abs(commDiff) < 1 ? "success" : commDiff > 0 ? "warning" : "info"} title={Math.abs(commDiff) < 1 ? "Tahminleriniz hakedişle uyumlu" : commDiff > 0 ? `Gerçek komisyon tahminden ${tl(commDiff)} fazla` : `Gerçek komisyon tahminden ${tl(-commDiff)} az`}>
                {recon.length} siparişte karşılaştırıldı. Fark büyükse fiyat kurallarındaki komisyon oranını güncelleyin.
              </Alert>
            </div>
            <Table>
              <THead><tr><Th>Sipariş</Th><Th className="text-right">Tutar</Th><Th className="text-right">Tahmini komisyon</Th><Th className="text-right">Gerçek komisyon</Th><Th className="text-right">Fark</Th><Th className="text-right">Gerçek kâr</Th></tr></THead>
              <TBody>
                {recon.slice(0, 50).map((r) => (
                  <tr key={r.o.id} className="hover:bg-zinc-50">
                    <Td><Link href={`/orders/${r.o.id}`} className="font-medium text-zinc-900 hover:text-brand-700">#{r.o.order_number}</Link></Td>
                    <Td className="tabular text-right">{tl(r.o.total_amount)}</Td>
                    <Td className="tabular text-right text-zinc-500">{tl(r.estComm)}</Td>
                    <Td className="tabular text-right">{tl(r.actualComm)}</Td>
                    <Td className={cx("tabular text-right", Math.abs(r.diff) < 0.5 ? "text-zinc-400" : r.diff > 0 ? "text-red-700" : "text-emerald-700")}>{r.diff > 0 ? "+" : ""}{tl(r.diff)}</Td>
                    <Td className={cx("tabular text-right font-medium", (r.realProfit ?? 0) < 0 ? "text-red-700" : "text-emerald-700")}>{r.realProfit == null ? "—" : tl(r.realProfit)}</Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          </>
        ) : (
          <EmptyState icon={Scale} title="Hakediş verisi yok" description="“Hakedişleri çek” ile Trendyol cari hesap hareketlerini alın; siparişler otomatik eşleşir." />
        )}
      </Card>

      <Card title="Ürün kârlılığı" description={`Son ${days} gün · ${num(byProduct.length)} ürün`} flush>
        {byProduct.length ? (
          <Table>
            <THead><tr><Th>Ürün</Th><Th className="text-right">Adet</Th><Th className="text-right">Ciro</Th><Th className="text-right">Tahmini kâr</Th><Th className="text-right">Marj</Th></tr></THead>
            <TBody>
              {byProduct.slice(0, 100).map((x) => (
                <tr key={x.key} className="hover:bg-zinc-50">
                  <Td className="max-w-md truncate">{prod(x.key) ? <Link href={`/products/${x.key}`} className="hover:text-brand-700">{x.label}</Link> : x.label}</Td>
                  <Td className="tabular text-right">{x.qty}</Td>
                  <Td className="tabular text-right">{tl(x.revenue)}</Td>
                  <Td className={cx("tabular text-right font-medium", x.profit < 0 ? "text-red-700" : "text-emerald-700")}>{tl(x.profit)}</Td>
                  <Td className="text-right"><Badge tone={x.revenue && x.profit / x.revenue >= 0.15 ? "green" : x.profit >= 0 ? "yellow" : "red"}>%{x.revenue ? Math.round((x.profit / x.revenue) * 100) : 0}</Badge></Td>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="Bu dönemde satış yok" />
        )}
      </Card>
      <p className="mt-4 text-xs text-zinc-500">* Gerçekleşen kâr: hakedişi gelmiş siparişlerde Trendyol&apos;un ödediği tutardan alış + kargo + masrafın düşülmesiyle bulunur.</p>
    </>
  );
}
