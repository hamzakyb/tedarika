import { AlertCircle, CheckCircle2, Clock, Plus, Settings2, Truck } from "lucide-react";
import Link from "next/link";
import { PageHero, heroBtn } from "@/components/hero";
import { IsoBars, Tilt } from "@/components/three-d";
import { ActionForm } from "@/components/action-form";
import { Badge, EmptyState, LinkButton } from "@/components/ui";
import { num, relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Supplier } from "@/lib/types";
import { runSupplierImport } from "../actions";

export default async function SuppliersPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("suppliers").select("*").order("created_at");
  const suppliers = (data ?? []) as Supplier[];
  const stats = await Promise.all(
    suppliers.map(async (s) => {
      const [all, inStock] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }).eq("supplier_id", s.id).eq("is_active", true),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("supplier_id", s.id).eq("is_active", true).gt("stock", 0),
      ]);
      return { all: all.count ?? 0, inStock: inStock.count ?? 0 };
    }),
  );

  return (
    <>
      <PageHero
        accent="emerald"
        title="Tedarikçiler"
        description="Ürün, fiyat ve stok bilgileri tedarikçilerinizin feed'lerinden otomatik çekilir."
        visual={<IsoBars size={110} />}
        actions={<Link href="/suppliers/new" className={heroBtn.primary}><Plus aria-hidden />Tedarikçi ekle</Link>}
        stats={[
          { label: "Tedarikçi", value: suppliers.length },
          { label: "Toplam ürün", value: stats.reduce((a, x) => a + x.all, 0), tone: "blue" },
          { label: "Stokta", value: stats.reduce((a, x) => a + x.inStock, 0), tone: "green" },
          { label: "Hatalı feed", value: suppliers.filter((x) => x.last_sync_status === "error").length, tone: suppliers.some((x) => x.last_sync_status === "error") ? "red" : undefined },
        ]}
      />

      {suppliers.length ? (
        <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((s, i) => {
            const mapped = Object.keys(s.field_mapping ?? {}).length > 0;
            return (
              <Tilt key={s.id} max={4}>
              <article className="card-spot animate-enter relative flex h-full flex-col overflow-hidden rounded-xl border border-zinc-200/80 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-md">
                <div className="flex items-start justify-between gap-3 p-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600"><Truck className="h-5 w-5" aria-hidden /></span>
                    <div className="min-w-0">
                      <Link href={`/suppliers/${s.id}`} className="block truncate font-semibold text-zinc-900 hover:text-brand-700">{s.name}</Link>
                      <div className="text-xs uppercase text-zinc-500">{s.feed_format} feed</div>
                    </div>
                  </div>
                  {!s.active ? <Badge>Pasif</Badge> : !mapped ? <Badge tone="orange">Kurulum bekliyor</Badge> : s.last_sync_status === "error" ? <Badge tone="red">Hata</Badge> : <Badge tone="green">Aktif</Badge>}
                </div>

                <dl className="grid grid-cols-2 border-y border-zinc-100 text-sm">
                  <div className="border-r border-zinc-100 px-5 py-3">
                    <dt className="text-xs text-zinc-500">Ürün</dt>
                    <dd className="tabular mt-0.5 text-lg font-semibold text-zinc-900">{num(stats[i].all)}</dd>
                  </div>
                  <div className="px-5 py-3">
                    <dt className="text-xs text-zinc-500">Stokta</dt>
                    <dd className="tabular mt-0.5 text-lg font-semibold text-zinc-900">{num(stats[i].inStock)}</dd>
                  </div>
                </dl>

                <div className="flex-1 px-5 py-3 text-sm">
                  {s.last_sync_status === "error" ? (
                    <p className="flex gap-2 text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span className="line-clamp-2">{s.last_sync_message}</span></p>
                  ) : s.last_synced_at ? (
                    <p className="flex gap-2 text-zinc-600"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />Son güncelleme {relativeTime(s.last_synced_at)}</p>
                  ) : (
                    <p className="flex gap-2 text-zinc-500"><Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Henüz içe aktarılmadı</p>
                  )}
                </div>

                <div className="flex items-center gap-2 border-t border-zinc-100 px-5 py-3">
                  {mapped ? (
                    <ActionForm action={runSupplierImport} submit="Şimdi güncelle" variant="secondary" size="sm" inline>
                      <input type="hidden" name="id" value={s.id} />
                    </ActionForm>
                  ) : (
                    <LinkButton href={`/suppliers/${s.id}`} size="sm">Alanları eşleştir</LinkButton>
                  )}
                  <LinkButton href={`/suppliers/${s.id}`} variant="ghost" size="sm" className="ml-auto"><Settings2 aria-hidden />Ayarlar</LinkButton>
                </div>
              </article>
              </Tilt>
            );
          })}
          <Link href="/suppliers/new" className="group animate-enter flex min-h-48 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 text-sm font-medium text-zinc-500 transition duration-300 hover:border-brand-400 hover:bg-surface hover:text-brand-700 hover:shadow-lg">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 transition duration-300 group-hover:rotate-90 group-hover:scale-110 group-hover:bg-brand-50"><Plus className="h-6 w-6" aria-hidden /></span>Yeni tedarikçi ekle
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 bg-surface">
          <EmptyState
            icon={Truck}
            title="İlk tedarikçinizi ekleyin"
            description="Tedarikçinizden bayi XML (veya JSON/CSV) feed adresini isteyin. Ürünler, fiyatlar ve stoklar buradan otomatik çekilir."
            action={<LinkButton href="/suppliers/new"><Plus aria-hidden />Tedarikçi ekle</LinkButton>}
          />
        </div>
      )}
    </>
  );
}
