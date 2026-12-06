import { Check, Download, Search, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { PageHero, heroBtn } from "@/components/hero";
import { ParcelBox } from "@/components/three-d";
import { ActionForm } from "@/components/action-form";
import { SegmentedBar } from "@/components/charts";
import { ORDER_STATUS_SERIES } from "@/lib/chart-colors";
import { Badge, Card, EmptyState, TBody, THead, Table, Tabs, Td, Th, Thumb } from "@/components/ui";
import { num, relativeTime, tl } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { marketplaceStatusTone, supplierTone } from "@/lib/tones";
import { MARKETPLACE_STATUS_LABEL, SUPPLIER_STATUS_LABEL, marketplaceLabel, type SupplierOrderStatus } from "@/lib/types";
import { setOrderStatus, syncAllOrders } from "../actions";

const PAGE_SIZE = 50;
const TABS: { key: string; label: string; tone?: "orange" | "red" }[] = [
  { key: "", label: "Tümü" },
  { key: "pending", label: "Tedarikçiye verilecek", tone: "orange" },
  { key: "ordered", label: "Tedarikçiye verildi" },
  { key: "shipped", label: "Kargoda" },
  { key: "delivered", label: "Teslim edildi" },
  { key: "problem", label: "Sorunlu", tone: "red" },
  { key: "cancelled", label: "İptal" },
];

type OrderRow = {
  id: string;
  marketplace: string;
  order_number: string;
  marketplace_status: string | null;
  customer_name: string | null;
  shipping_address: { city?: string; district?: string } | null;
  total_amount: number;
  estimated_profit: number | null;
  order_date: string | null;
  supplier_status: SupplierOrderStatus;
  order_items: { title: string; quantity: number; products: { images: string[] } | null }[];
};

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const sp = await searchParams;
  const status = typeof sp.supplier_status === "string" ? sp.supplier_status : "";
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const { supabase } = await requireUser();

  let query = supabase
    .from("orders")
    .select(
      "id, marketplace, order_number, marketplace_status, customer_name, shipping_address, total_amount, estimated_profit, order_date, supplier_status, order_items(title, quantity, products(images))",
      { count: "exact" },
    );
  if (status) query = query.eq("supplier_status", status);
  if (q) {
    const safe = q.replace(/[%,()]/g, " ");
    query = query.or(`order_number.ilike.%${safe}%,customer_name.ilike.%${safe}%`);
  }
  const { data, count } = await query
    .order("order_date", { ascending: false, nullsFirst: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const orders = (data ?? []) as unknown as OrderRow[];

  const counts = Object.fromEntries(
    await Promise.all(
      TABS.filter((t) => t.key).map(async (t) => {
        const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("supplier_status", t.key);
        return [t.key, count ?? 0] as const;
      }),
    ),
  );
  const href = (params: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ supplier_status: status, q, ...params }).filter(([, v]) => v));
    return `/orders${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHero
        title="Siparişler"
        description="Pazaryeri siparişlerini tedarikçinize iletin ve kargoya kadar takip edin."
        visual={<ParcelBox size={100} />}
        actions={
          <>
            <ActionForm action={syncAllOrders} submit={<><Download aria-hidden />Yeni siparişleri çek</>} inline />
            <Link href="/orders?supplier_status=pending" className={heroBtn.ghost}>Bekleyenleri göster</Link>
          </>
        }
        stats={[
          { label: "Tedarikçiye verilecek", value: counts.pending ?? 0, tone: "orange" },
          { label: "Tedarikçiye verildi", value: counts.ordered ?? 0, tone: "blue" },
          { label: "Kargoda", value: counts.shipped ?? 0 },
          { label: "Teslim edildi", value: counts.delivered ?? 0, tone: "green" },
        ]}
      />

      <Card title="Tedarik süreci" description="Tüm siparişlerin durum dağılımı · bir parçanın üzerine gelin" className="mb-6">
        <SegmentedBar
          totalLabel="Sipariş durumları"
          parts={[
            { key: "pending", label: "Tedarikçiye verilecek", value: counts.pending ?? 0, color: ORDER_STATUS_SERIES.pending.css, ink: ORDER_STATUS_SERIES.pending.ink },
            { key: "ordered", label: "Tedarikçiye verildi", value: counts.ordered ?? 0, color: ORDER_STATUS_SERIES.ordered.css, ink: ORDER_STATUS_SERIES.ordered.ink },
            { key: "shipped", label: "Kargoda", value: counts.shipped ?? 0, color: ORDER_STATUS_SERIES.shipped.css, ink: ORDER_STATUS_SERIES.shipped.ink },
            { key: "delivered", label: "Teslim edildi", value: counts.delivered ?? 0, color: ORDER_STATUS_SERIES.delivered.css, ink: ORDER_STATUS_SERIES.delivered.ink },
            { key: "other", label: "İptal / sorunlu", value: (counts.cancelled ?? 0) + (counts.problem ?? 0), color: ORDER_STATUS_SERIES.other.css, ink: ORDER_STATUS_SERIES.other.ink },
          ]}
        />
      </Card>

      <Card flush>
        <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-2">
          <Tabs
            className="border-b-0"
            items={TABS.map((t) => ({
              href: href({ supplier_status: t.key, page: "" }),
              label: t.label,
              count: t.key ? counts[t.key] : null,
              active: status === t.key,
              tone: t.tone,
            }))}
          />
          <form className="relative mb-2 w-full sm:w-72">
            {status && <input type="hidden" name="supplier_status" value={status} />}
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input name="q" defaultValue={q} placeholder="Sipariş no veya müşteri ara" aria-label="Sipariş ara" className="h-9 w-full rounded-lg border border-zinc-300 bg-surface pl-9 pr-3 text-sm placeholder:text-zinc-400 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15" />
          </form>
        </div>
        <div className="border-t border-zinc-200" />

        {orders.length ? (
          <>
          {/* Mobil: kart listesi */}
          <ul className="stagger divide-y divide-zinc-100 md:hidden">
            {orders.map((o) => {
              const first = o.order_items[0];
              const cancelled = ["Cancelled", "UnSupplied", "Returned"].includes(o.marketplace_status ?? "");
              return (
                <li key={o.id} className="relative px-4 py-3.5 active:bg-zinc-50">
                  <div className="flex items-start gap-3">
                    <Thumb src={first?.products?.images?.[0]} size={48} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/orders/${o.id}`} className="font-semibold text-zinc-900 after:absolute after:inset-0 after:content-['']">#{o.order_number}</Link>
                        <span className="tabular shrink-0 font-semibold text-zinc-900">{tl(o.total_amount)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-sm text-zinc-600">{o.customer_name || "—"}{o.shipping_address?.city ? ` · ${o.shipping_address.city}` : ""}</div>
                      <div className="mt-0.5 truncate text-xs text-zinc-500">{first ? `${first.quantity > 1 ? `${first.quantity}× ` : ""}${first.title}` : ""}{o.order_items.length > 1 ? ` +${o.order_items.length - 1}` : ""}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {cancelled ? (
                          <Badge tone={marketplaceStatusTone(o.marketplace_status)}>{MARKETPLACE_STATUS_LABEL[o.marketplace_status ?? ""] ?? o.marketplace_status}</Badge>
                        ) : (
                          <Badge tone={supplierTone(o.supplier_status)}>{SUPPLIER_STATUS_LABEL[o.supplier_status]}</Badge>
                        )}
                        <span className="text-xs text-zinc-400">{relativeTime(o.order_date)}</span>
                        {o.estimated_profit != null && !cancelled && <span className={`tabular ml-auto text-xs font-medium ${Number(o.estimated_profit) < 0 ? "text-red-600" : "text-emerald-700"}`}>kâr {tl(o.estimated_profit)}</span>}
                      </div>
                      {o.supplier_status === "pending" && !cancelled && (
                        <div className="relative z-10 mt-2.5 [&_button]:w-full [&_form]:flex">
                          <ActionForm action={setOrderStatus} submit={<><Check aria-hidden />Tedarikçiye verildi</>} variant="secondary" size="sm" inline className="w-full">
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="supplier_status" value="ordered" />
                          </ActionForm>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block">
          <Table>
            <THead>
              <tr>
                <Th>Sipariş</Th>
                <Th>Müşteri</Th>
                <Th>Ürünler</Th>
                <Th className="text-right">Tutar</Th>
                <Th>Durum</Th>
                <Th className="text-right"><span className="sr-only">İşlem</span></Th>
              </tr>
            </THead>
            <TBody>
              {orders.map((o) => {
                const first = o.order_items[0];
                const more = o.order_items.length - 1;
                const cancelled = ["Cancelled", "UnSupplied", "Returned"].includes(o.marketplace_status ?? "");
                return (
                  <tr key={o.id} className="group relative transition-colors hover:bg-zinc-50">
                    <Td>
                      <Link href={`/orders/${o.id}`} className="font-medium text-zinc-900 after:absolute after:inset-0 after:content-['']">#{o.order_number}</Link>
                      <div className="text-xs text-zinc-500">{marketplaceLabel(o.marketplace)} · {relativeTime(o.order_date)}</div>
                    </Td>
                    <Td>
                      <div className="text-zinc-900">{o.customer_name || "—"}</div>
                      <div className="text-xs text-zinc-500">{[o.shipping_address?.district, o.shipping_address?.city].filter(Boolean).join(", ")}</div>
                    </Td>
                    <Td>
                      {first && (
                        <div className="flex max-w-xs items-center gap-3">
                          <Thumb src={first.products?.images?.[0]} size={36} />
                          <div className="min-w-0">
                            <div className="truncate text-zinc-800">{first.quantity > 1 && <b>{first.quantity}× </b>}{first.title}</div>
                            {more > 0 && <div className="text-xs text-zinc-500">+{more} ürün daha</div>}
                          </div>
                        </div>
                      )}
                    </Td>
                    <Td className="text-right">
                      <div className="tabular font-medium text-zinc-900">{tl(o.total_amount)}</div>
                      {o.estimated_profit != null && !cancelled && (
                        <div className={`tabular text-xs ${Number(o.estimated_profit) < 0 ? "text-red-600" : "text-emerald-700"}`}>kâr {tl(o.estimated_profit)}</div>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        {cancelled ? (
                          <Badge tone={marketplaceStatusTone(o.marketplace_status)}>{MARKETPLACE_STATUS_LABEL[o.marketplace_status ?? ""] ?? o.marketplace_status}</Badge>
                        ) : (
                          <>
                            <Badge tone={supplierTone(o.supplier_status)}>{SUPPLIER_STATUS_LABEL[o.supplier_status]}</Badge>
                            <span className="text-xs text-zinc-500">Pazaryeri: {MARKETPLACE_STATUS_LABEL[o.marketplace_status ?? ""] ?? o.marketplace_status}</span>
                          </>
                        )}
                      </div>
                    </Td>
                    <Td className="relative z-10 text-right">
                      {o.supplier_status === "pending" && !cancelled && (
                        <ActionForm action={setOrderStatus} submit={<><Check aria-hidden />Verildi</>} variant="secondary" size="sm" inline>
                          <input type="hidden" name="id" value={o.id} />
                          <input type="hidden" name="supplier_status" value="ordered" />
                        </ActionForm>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </TBody>
          </Table>
          </div>
          </>
        ) : (
          <EmptyState
            icon={ShoppingBag}
            title={q || status ? "Bu filtrede sipariş yok" : "Henüz sipariş yok"}
            description={q || status ? "Başka bir sekme seçin veya aramayı temizleyin." : "Pazaryeri hesabınız bağlıysa “Yeni siparişleri çek” ile alabilirsiniz."}
            action={(q || status) && <Link href="/orders" className="text-sm font-medium text-brand-700 hover:underline">Tüm siparişleri göster</Link>}
          />
        )}

        {(count ?? 0) > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-3 text-sm">
            <span className="text-zinc-500">{num(count)} sipariş · sayfa {page}</span>
            <div className="flex gap-2">
              {page > 1 && <Link className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50" href={href({ page: String(page - 1) })}>Önceki</Link>}
              {page * PAGE_SIZE < (count ?? 0) && <Link className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50" href={href({ page: String(page + 1) })}>Sonraki</Link>}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
