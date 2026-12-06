import { ParcelBox } from "@/components/three-d";
import { Ban, Check, ExternalLink, Mail, MapPin, Package, PackageCheck, Phone, ShoppingCart, StickyNote, Truck, TriangleAlert, Undo2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PriceBar } from "@/components/charts";
import { CopyButton } from "@/components/copy-button";
import { Alert, Badge, Card, Input, PageHeader, Textarea, Thumb, cx } from "@/components/ui";
import { dateTime, tl } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { marketplaceStatusTone } from "@/lib/tones";
import { MARKETPLACE_STATUS_LABEL, SUPPLIER_STATUS_LABEL, marketplaceLabel, type SupplierOrderStatus } from "@/lib/types";
import { markPicking, setOrderStatus, updateOrder } from "../../actions";

type Item = {
  id: string;
  title: string;
  barcode: string | null;
  sku: string | null;
  quantity: number;
  unit_price: number;
  unit_cost: number | null;
  product_id: string | null;
  products: { supplier_sku: string; images: string[] } | null;
  suppliers: { name: string; contact_email: string | null; contact_phone: string | null; notes: string | null } | null;
};

const STEPS: { key: SupplierOrderStatus; label: string; icon: typeof Check }[] = [
  { key: "pending", label: "Sipariş geldi", icon: ShoppingCart },
  { key: "ordered", label: "Tedarikçiye verildi", icon: Package },
  { key: "shipped", label: "Kargoda", icon: Truck },
  { key: "delivered", label: "Teslim edildi", icon: PackageCheck },
];

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: order } = await supabase
    .from("orders")
    .select("*, order_items(*, products(supplier_sku, images), suppliers(name, contact_email, contact_phone, notes))")
    .eq("id", id)
    .maybeSingle();
  if (!order) notFound();

  const items = order.order_items as Item[];
  const status = order.supplier_status as SupplierOrderStatus;
  const cancelledAtMarketplace = ["Cancelled", "UnSupplied", "Returned"].includes(order.marketplace_status ?? "");
  const addr = (order.shipping_address ?? {}) as Record<string, string>;
  const name = addr.fullName ?? ([addr.firstName, addr.lastName].filter(Boolean).join(" ") || order.customer_name);
  const street = addr.fullAddress ?? [addr.address1, addr.address2, addr.neighborhood].filter(Boolean).join(", ");
  const cityLine = [addr.district, addr.city, addr.postalCode].filter(Boolean).join(" / ");
  const fullAddress = [name, street, cityLine, addr.phone ? `Tel: ${addr.phone}` : null].filter(Boolean).join("\n");

  const suppliers = [...new Map(items.filter((i) => i.suppliers).map((i) => [i.suppliers!.name, i.suppliers!])).values()];
  const supplierText =
    `Sipariş no: ${order.order_number}\n` +
    items.map((i) => `• ${i.quantity} adet — ${i.products?.supplier_sku ?? i.sku ?? i.barcode} — ${i.title}`).join("\n") +
    `\n\nTeslimat adresi:\n${fullAddress}` +
    (order.cargo_tracking_number ? `\n\nKargo: ${order.cargo_provider ?? ""} — kargo kodu ${order.cargo_tracking_number}` : "");

  const subtotal = items.reduce((a, i) => a + Number(i.unit_price) * i.quantity, 0);
  const cost = order.total_cost != null ? Number(order.total_cost) : null;
  const profit = order.estimated_profit != null ? Number(order.estimated_profit) : null;
  const commission = cost != null && profit != null ? Number(order.total_amount) - cost - profit : null;

  const stepIndex = STEPS.findIndex((s) => s.key === status);
  const next = stepIndex >= 0 && stepIndex < STEPS.length - 1 ? STEPS[stepIndex + 1] : null;

  return (
    <>
      <PageHeader
        visual={<ParcelBox size={64} />}
        breadcrumbs={[{ href: "/orders", label: "Siparişler" }]}
        title={`Sipariş #${order.order_number}`}
        meta={
          <>
            <Badge tone="gray" dot={false}>{marketplaceLabel(order.marketplace)}</Badge>
            <Badge tone={marketplaceStatusTone(order.marketplace_status)}>Pazaryeri: {MARKETPLACE_STATUS_LABEL[order.marketplace_status] ?? order.marketplace_status}</Badge>
            <span className="text-sm text-zinc-500">{dateTime(order.order_date)}</span>
          </>
        }
      />

      {cancelledAtMarketplace && status !== "cancelled" && (
        <div className="mb-6">
          <Alert tone="danger" title="Bu sipariş pazaryerinde iptal / iade durumunda.">
            Tedarikçiye sipariş verdiyseniz iptal edin, ardından bu siparişi “İptal” olarak işaretleyin.
          </Alert>
        </div>
      )}

      {/* Tedarik süreci */}
      <Card className="mb-6">
        {status === "cancelled" || status === "problem" ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className={cx("flex h-10 w-10 items-center justify-center rounded-full", status === "problem" ? "bg-red-50 text-red-600" : "bg-zinc-100 text-zinc-500")}>
                {status === "problem" ? <TriangleAlert className="h-5 w-5" /> : <Ban className="h-5 w-5" />}
              </span>
              <div>
                <div className="font-medium text-zinc-900">{SUPPLIER_STATUS_LABEL[status]}</div>
                <div className="text-sm text-zinc-500">{order.notes || "Not eklenmemiş."}</div>
              </div>
            </div>
            <ActionForm action={setOrderStatus} submit={<><Undo2 aria-hidden />Beklemeye geri al</>} variant="secondary" inline>
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="supplier_status" value="pending" />
            </ActionForm>
          </div>
        ) : (
          <>
            <ol className="stagger grid grid-cols-4 gap-2">
              {STEPS.map((s, i) => {
                const done = i < stepIndex;
                const current = i === stepIndex;
                return (
                  <li key={s.key} className="relative flex flex-col items-center text-center">
                    {i > 0 && <span className={cx("absolute right-1/2 top-5 h-0.5 w-full -translate-y-1/2", i <= stepIndex ? "bg-brand-500" : "bg-zinc-200")} aria-hidden />}
                    <span
                      className={cx(
                        "relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2",
                        done && "border-brand-500 bg-brand-500 text-white",
                        current && "animate-ping-soft border-brand-500 bg-surface text-brand-600",
                        !done && !current && "border-zinc-200 bg-surface text-zinc-400",
                      )}
                    >
                      {done ? <Check className="h-5 w-5" /> : <s.icon className="h-5 w-5" />}
                    </span>
                    <span className={cx("mt-2 text-xs sm:text-sm", current ? "font-semibold text-zinc-900" : done ? "text-zinc-700" : "text-zinc-400")}>{s.label}</span>
                  </li>
                );
              })}
            </ol>

            {next && !cancelledAtMarketplace && (
              <div className="mt-6 flex flex-wrap items-end justify-between gap-4 rounded-lg bg-zinc-50 p-4">
                <div className="text-sm">
                  <div className="font-medium text-zinc-900">Sıradaki adım: {next.label}</div>
                  <div className="text-zinc-500">
                    {status === "pending" && "Aşağıdaki sipariş metnini tedarikçinize iletin, sonra bu adımı işaretleyin."}
                    {status === "ordered" && "Tedarikçi paketi kargoya verdiğinde işaretleyin."}
                    {status === "shipped" && "Müşteri teslim aldığında işaretleyin."}
                  </div>
                </div>
                <ActionForm action={setOrderStatus} submit={<><Check aria-hidden />{next.label} olarak işaretle</>} inline>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="supplier_status" value={next.key} />
                  {status === "pending" && (
                    <Input name="supplier_order_ref" placeholder="Tedarikçi sipariş no (isteğe bağlı)" defaultValue={order.supplier_order_ref ?? ""} className="w-64" aria-label="Tedarikçi sipariş no" />
                  )}
                </ActionForm>
              </div>
            )}
            {order.supplier_order_ref && <p className="mt-3 text-sm text-zinc-500">Tedarikçi sipariş no: <span className="font-mono text-zinc-800">{order.supplier_order_ref}</span></p>}
          </>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Ürünler" flush>
            <ul className="divide-y divide-zinc-100">
              {items.map((i) => (
                <li key={i.id} className="flex items-center gap-4 px-5 py-4">
                  <Thumb src={i.products?.images?.[0]} size={56} />
                  <div className="min-w-0 flex-1">
                    {i.product_id ? (
                      <Link href={`/products/${i.product_id}`} className="font-medium text-zinc-900 hover:text-brand-700">{i.title}</Link>
                    ) : (
                      <span className="font-medium text-zinc-900">{i.title}</span>
                    )}
                    <div className="mt-0.5 text-xs text-zinc-500">
                      Tedarikçi kodu <span className="font-mono">{i.products?.supplier_sku ?? i.sku ?? "—"}</span> · Barkod <span className="font-mono">{i.barcode ?? "—"}</span>
                      {i.suppliers && <> · {i.suppliers.name}</>}
                    </div>
                    {!i.product_id && <div className="mt-1"><Badge tone="red">Panelde eşleşen ürün yok</Badge></div>}
                  </div>
                  <div className="text-right text-sm">
                    <div className="tabular font-medium text-zinc-900">{i.quantity} × {tl(i.unit_price)}</div>
                    <div className="tabular text-xs text-zinc-500">alış {tl(i.unit_cost)}</div>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-zinc-100 bg-zinc-50/60 px-5 py-4 text-sm">
              <Row label="Ürün toplamı" value={tl(subtotal)} />
              <Row label="Müşterinin ödediği" value={tl(order.total_amount)} />
              {commission != null && <Row label="Tahmini komisyon" value={`− ${tl(commission)}`} muted />}
              {cost != null && <Row label="Alış + kargo + masraf" value={`− ${tl(cost)}`} muted />}
              <div className="!mt-3 flex justify-between border-t border-zinc-200 pt-3 font-semibold">
                <dt>Tahmini net kâr</dt>
                <dd className={cx("tabular", profit == null ? "text-zinc-400" : profit < 0 ? "text-red-700" : "text-emerald-700")}>{profit == null ? "Hesaplanamadı" : tl(profit)}</dd>
              </div>
            </dl>
            {cost != null && profit != null && commission != null && (
              <div className="border-t border-zinc-100 px-5 py-4">
                <div className="mb-2 text-xs font-medium text-zinc-500">Müşterinin ödediği tutarın kırılımı</div>
                <PriceBar cost={items.reduce((a, i) => a + Number(i.unit_cost ?? 0) * i.quantity, 0)} shipping={Math.max(0, cost - items.reduce((a, i) => a + Number(i.unit_cost ?? 0) * i.quantity, 0))} commission={commission} profit={profit} />
              </div>
            )}
          </Card>

          <Card
            title="Tedarikçiye iletilecek sipariş"
            description="Kopyalayıp tedarikçinizin paneline, WhatsApp'a veya e-postaya yapıştırın."
            actions={<CopyButton text={supplierText} label="Metni kopyala" />}
          >
            <pre className="whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-4 font-mono text-[13px] leading-relaxed text-zinc-800">{supplierText}</pre>
            {suppliers.map((s) => (
              <div key={s.name} className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <span className="font-medium text-zinc-900">{s.name}</span>
                {s.contact_email && (
                  <a className="inline-flex items-center gap-1.5 text-brand-700 hover:underline" href={`mailto:${s.contact_email}?subject=${encodeURIComponent(`Sipariş ${order.order_number}`)}&body=${encodeURIComponent(supplierText)}`}>
                    <Mail className="h-4 w-4" aria-hidden />E-posta ile gönder
                  </a>
                )}
                {s.contact_phone && <span className="inline-flex items-center gap-1.5 text-zinc-600"><Phone className="h-4 w-4" aria-hidden />{s.contact_phone}</span>}
                {s.notes && <p className="w-full text-xs text-zinc-500">{s.notes}</p>}
              </div>
            ))}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Teslimat adresi" icon={MapPin} actions={<CopyButton text={fullAddress} />}>
            <address className="text-sm not-italic leading-relaxed text-zinc-800">
              <div className="font-medium">{name}</div>
              <div>{street}</div>
              <div>{cityLine}</div>
              {addr.phone && <div className="mt-1 text-zinc-500">{addr.phone}</div>}
            </address>
          </Card>

          <Card title="Kargo" icon={Truck}>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-2"><span className="text-zinc-500">Firma</span><span className="text-zinc-900">{order.cargo_provider ?? "—"}</span></div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">Kargo kodu</span>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-zinc-900">{order.cargo_tracking_number ?? "—"}</span>
                  {order.cargo_tracking_number && <CopyButton text={order.cargo_tracking_number} label="Kopyala" />}
                </span>
              </div>
              {order.cargo_tracking_link && (
                <a href={order.cargo_tracking_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                  Kargoyu takip et <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
              <p className="rounded-md bg-zinc-50 p-3 text-xs text-zinc-500">Anlaşmalı kargoda bu kodu tedarikçinize verin; paketi bu kodla göndersin.</p>
            </div>
          </Card>

          {order.marketplace === "trendyol" && order.marketplace_status === "Created" && (
            <Card title="Trendyol durumu" icon={Package}>
              <p className="mb-4 text-sm text-zinc-600">Tedarikçiye ilettikten sonra paketi “Hazırlanıyor” yapın. Müşteri siparişin işlendiğini görür.</p>
              <ActionForm action={markPicking} submit="Hazırlanıyor (Picking) yap" variant="secondary">
                <input type="hidden" name="id" value={order.id} />
              </ActionForm>
            </Card>
          )}

          <Card title="Notlar" icon={StickyNote}>
            <ActionForm action={updateOrder} submit="Notu kaydet" variant="secondary" size="sm">
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="supplier_status" value={status} />
              <input type="hidden" name="supplier_order_ref" value={order.supplier_order_ref ?? ""} />
              <Textarea name="notes" rows={3} defaultValue={order.notes ?? ""} placeholder="Bu siparişle ilgili notunuz…" aria-label="Not" />
            </ActionForm>
            {status !== "problem" && status !== "cancelled" && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-4">
                <ActionForm action={setOrderStatus} submit={<><TriangleAlert aria-hidden />Sorunlu</>} variant="ghost" size="sm" inline>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="supplier_status" value="problem" />
                </ActionForm>
                <ActionForm action={setOrderStatus} submit={<><Ban aria-hidden />İptal edildi</>} variant="ghost" size="sm" inline confirm="Sipariş iptal olarak işaretlensin mi?">
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="supplier_status" value="cancelled" />
                </ActionForm>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className={muted ? "text-zinc-500" : "text-zinc-700"}>{label}</dt>
      <dd className={cx("tabular", muted ? "text-zinc-500" : "text-zinc-900")}>{value}</dd>
    </div>
  );
}
