import { Check, Download, ExternalLink, PackageX, ShieldCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PageHero } from "@/components/hero";
import { ParcelBox } from "@/components/three-d";
import { Badge, Card, EmptyState, Tabs, Textarea, cx } from "@/components/ui";
import { relativeTime, tl } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { RETURN_STATUS_LABEL, marketplaceLabel } from "@/lib/types";
import { approveReturn, startJob, updateReturn } from "../feature-actions";

const FLOW = ["pending", "requested", "shipped_back", "refunded", "closed"] as const;
const NEXT_LABEL: Record<string, string> = {
  pending: "Tedarikçiye iade bildirdim",
  requested: "Ürün tedarikçiye gönderildi",
  shipped_back: "Tedarikçi ücreti iade etti",
  refunded: "İadeyi kapat",
};

type Ret = {
  id: string;
  account_id: string;
  marketplace: string;
  claim_id: string;
  order_number: string | null;
  order_id: string | null;
  claim_date: string | null;
  marketplace_status: string | null;
  reason: string | null;
  customer_note: string | null;
  items: { claimItemId: string; barcode: string | null; title: string; quantity: number; price: number; status: string }[];
  total_amount: number | null;
  cargo_tracking_number: string | null;
  supplier_status: string;
  notes: string | null;
};

export default async function ReturnsPage({ searchParams }: PageProps<"/returns">) {
  const sp = await searchParams;
  const tab = typeof sp.status === "string" ? sp.status : "";
  const { supabase } = await requireUser();
  const [{ data }, { data: accounts }] = await Promise.all([
    supabase.from("returns").select("*").order("claim_date", { ascending: false }).limit(300),
    supabase.from("marketplace_accounts").select("id, name, marketplace").eq("active", true).in("marketplace", ["trendyol"]),
  ]);
  const all = (data ?? []) as Ret[];
  const list = tab ? all.filter((r) => r.supplier_status === tab) : all;
  const count = (st: string) => all.filter((r) => r.supplier_status === st).length;
  const open = all.filter((r) => r.supplier_status !== "closed");

  return (
    <>
      <PageHero
        title="İadeler"
        description="Pazaryerinden gelen iade taleplerini takip edin, tedarikçinize iletin ve ücret iadesini kapatın."
        visual={<ParcelBox size={100} />}
        actions={
          accounts?.[0] && (
            <ActionForm action={startJob} submit={<><Download aria-hidden />İadeleri çek</>} inline>
              <input type="hidden" name="kind" value="sync_returns" />
              <input type="hidden" name="accountId" value={accounts[0].id} />
            </ActionForm>
          )
        }
        stats={[
          { label: "İşlem bekleyen", value: count("pending"), tone: count("pending") ? "orange" : undefined },
          { label: "Tedarikçide", value: count("requested") + count("shipped_back"), tone: "blue" },
          { label: "Açık iade tutarı", value: open.reduce((a, r) => a + Number(r.total_amount ?? 0), 0), format: "tl", tone: "red" },
          { label: "Kapanan", value: count("closed") + count("refunded"), tone: "green" },
        ]}
      />

      <Card flush>
        <div className="px-5 pt-1">
          <Tabs
            className="border-b-0"
            items={[{ href: "/returns", label: "Tümü", count: all.length, active: !tab }, ...FLOW.map((st) => ({ href: `/returns?status=${st}`, label: RETURN_STATUS_LABEL[st], count: count(st), active: tab === st, tone: st === "pending" ? ("orange" as const) : undefined }))]}
          />
        </div>
        <div className="border-t border-zinc-200" />
        {list.length ? (
          <ul className="stagger divide-y divide-zinc-100">
            {list.map((r) => {
              const idx = FLOW.indexOf(r.supplier_status as (typeof FLOW)[number]);
              const next = idx >= 0 && idx < FLOW.length - 1 ? FLOW[idx + 1] : null;
              const canApprove = ["Created", "WaitingInAction"].includes(r.marketplace_status ?? "");
              return (
                <li key={r.id} className="px-5 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600"><Undo2 className="h-5 w-5" aria-hidden /></span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-zinc-900">İade {r.claim_id}</span>
                          <Badge tone={r.marketplace_status === "Accepted" ? "green" : r.marketplace_status === "Rejected" ? "red" : "yellow"}>Pazaryeri: {r.marketplace_status ?? "—"}</Badge>
                        </div>
                        <div className="mt-0.5 text-sm text-zinc-500">
                          {marketplaceLabel(r.marketplace)} · {relativeTime(r.claim_date)}
                          {r.order_number && <> · Sipariş {r.order_id ? <Link href={`/orders/${r.order_id}`} className="text-brand-700 hover:underline">#{r.order_number}</Link> : `#${r.order_number}`}</>}
                        </div>
                      </div>
                    </div>
                    <span className="tabular text-lg font-semibold text-zinc-900">{tl(r.total_amount)}</span>
                  </div>

                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="space-y-2 text-sm">
                      <div className="rounded-lg bg-zinc-50 p-3">
                        <div className="text-xs font-medium text-zinc-500">İade sebebi</div>
                        <div className="font-medium text-zinc-900">{r.reason ?? "—"}</div>
                        {r.customer_note && <p className="mt-1 text-zinc-600">“{r.customer_note}”</p>}
                      </div>
                      {r.items.map((i) => (
                        <div key={i.claimItemId} className="flex items-center justify-between gap-3 text-zinc-700">
                          <span className="min-w-0 truncate">{i.quantity}× {i.title} <span className="font-mono text-xs text-zinc-400">{i.barcode}</span></span>
                          <span className="tabular shrink-0">{tl(i.price)}</span>
                        </div>
                      ))}
                      {r.cargo_tracking_number && <div className="text-xs text-zinc-500">İade kargo kodu: <span className="font-mono">{r.cargo_tracking_number}</span></div>}
                    </div>

                    <div>
                      <ol className="mb-3 flex items-center gap-1" aria-label="Tedarikçi iade süreci">
                        {FLOW.map((st, i) => (
                          <li key={st} className="flex flex-1 flex-col items-center gap-1 text-center">
                            <span className={cx("h-1.5 w-full rounded-full", i <= idx ? "bg-brand-500" : "bg-zinc-200")} />
                            <span className={cx("text-[10px] leading-tight sm:text-[11px]", i === idx ? "font-semibold text-zinc-900" : "text-zinc-400")}>{RETURN_STATUS_LABEL[st]}</span>
                          </li>
                        ))}
                      </ol>
                      <div className="flex flex-wrap gap-2">
                        {next && (
                          <ActionForm action={updateReturn} submit={<><Check aria-hidden />{NEXT_LABEL[r.supplier_status]}</>} size="sm" inline>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="supplier_status" value={next} />
                          </ActionForm>
                        )}
                        {canApprove && (
                          <ActionForm action={approveReturn} submit={<><ShieldCheck aria-hidden />Pazaryerinde onayla</>} variant="secondary" size="sm" inline confirm="İade talebi pazaryerinde onaylansın mı? Müşteriye para iadesi başlar.">
                            <input type="hidden" name="id" value={r.id} />
                          </ActionForm>
                        )}
                      </div>
                      <details className="mt-3 rounded-lg border border-zinc-200">
                        <summary className="cursor-pointer px-3 py-2 text-sm text-zinc-600">Not {r.notes ? "· " + r.notes.slice(0, 40) : "ekle"}</summary>
                        <div className="border-t border-zinc-200 p-3">
                          <ActionForm action={updateReturn} submit="Notu kaydet" variant="secondary" size="sm">
                            <input type="hidden" name="id" value={r.id} />
                            <Textarea name="notes" rows={2} defaultValue={r.notes ?? ""} placeholder="Tedarikçiyle yazışma, değişim bilgisi…" aria-label="Not" />
                          </ActionForm>
                        </div>
                      </details>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={PackageX} title={tab ? "Bu durumda iade yok" : "Henüz iade yok"} description="Trendyol iade talepleri otomatik senkronla buraya düşer." />
        )}
      </Card>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-zinc-500">
        <ExternalLink className="h-3.5 w-3.5" aria-hidden />İade reddi (itiraz) belge yüklemesi gerektirdiği için şimdilik Trendyol satıcı panelinden yapılır.
      </p>
    </>
  );
}
