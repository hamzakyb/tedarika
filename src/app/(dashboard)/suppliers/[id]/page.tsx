import { IsoBars } from "@/components/three-d";
import { AlertCircle, CheckCircle2, Download, Package, Trash2 } from "lucide-react";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { RankedBars } from "@/components/charts";
import { Alert, Badge, Card, LinkButton, PageHeader, Stat } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Supplier } from "@/lib/types";
import { deleteSupplier, runSupplierImport } from "../../actions";
import { SupplierForm } from "../supplier-form";
import { MappingEditor } from "./mapping-editor";

export default async function SupplierPage({ params }: PageProps<"/suppliers/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("suppliers").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const supplier = data as Supplier;
  const mapped = Object.keys(supplier.field_mapping ?? {}).length > 0;
  const { data: catRows } = await supabase.from("products").select("category_name").eq("supplier_id", id).eq("is_active", true).limit(5000);
  const catMap = new Map<string, number>();
  for (const r of catRows ?? []) if (r.category_name) catMap.set(r.category_name, (catMap.get(r.category_name) ?? 0) + 1);
  const topCats = [...catMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ key: k, label: k.split(" > ").slice(-2).join(" › "), value: v, href: `/products?category=${encodeURIComponent(k)}` }));
  const [all, inStock, inactive] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }).eq("supplier_id", id).eq("is_active", true),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("supplier_id", id).eq("is_active", true).gt("stock", 0),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("supplier_id", id).eq("is_active", false),
  ]);

  return (
    <>
      <PageHeader
        visual={<IsoBars size={76} />}
        breadcrumbs={[{ href: "/suppliers", label: "Tedarikçiler" }]}
        title={supplier.name}
        meta={
          <>
            {!supplier.active ? <Badge>Pasif</Badge> : mapped ? <Badge tone="green">Aktif</Badge> : <Badge tone="orange">Kurulum bekliyor</Badge>}
            <span className="text-sm uppercase text-zinc-500">{supplier.feed_format} feed</span>
          </>
        }
        actions={
          <>
            <LinkButton variant="secondary" href={`/products?supplier=${supplier.id}`}><Package aria-hidden />Ürünleri gör</LinkButton>
            {mapped && (
              <ActionForm action={runSupplierImport} submit={<><Download aria-hidden />Şimdi içe aktar</>} inline pendingLabel="İçe aktarılıyor…">
                <input type="hidden" name="id" value={supplier.id} />
              </ActionForm>
            )}
          </>
        }
      />

      {mapped && (
        <div className="stagger mb-6 grid gap-4 sm:grid-cols-3">
          <Stat label="Aktif ürün" count={{ value: all.count ?? 0 }} icon={Package} />
          <Stat label="Stokta" count={{ value: inStock.count ?? 0 }} tone="green" icon={CheckCircle2} />
          <Stat label="Feed'den kalkan" count={{ value: inactive.count ?? 0 }} sub="Stok 0 olarak gönderilir" icon={AlertCircle} tone={(inactive.count ?? 0) ? "red" : undefined} />
        </div>
      )}

      {topCats.length > 0 && (
        <Card title="Kategorilere göre ürün" description="Bu tedarikçideki en kalabalık kategoriler" className="mb-6">
          <RankedBars items={topCats} color="var(--series-blue)" />
        </Card>
      )}

      {supplier.last_sync_status && (
        <div className="mb-6">
          {supplier.last_sync_status === "error" ? (
            <Alert tone="danger" title={`Son içe aktarma başarısız · ${relativeTime(supplier.last_synced_at)}`}>{supplier.last_sync_message}</Alert>
          ) : (
            <div className="flex items-start gap-2 text-sm text-zinc-600">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
              <span>Son içe aktarma {relativeTime(supplier.last_synced_at)}: {supplier.last_sync_message}</span>
            </div>
          )}
        </div>
      )}

      <div className="space-y-6">
        <Card
          title="Alan eşleştirme"
          description="Feed'deki alanların panelde neye karşılık geldiğini seçin."
          actions={mapped ? <Badge tone="green">Tamamlandı</Badge> : <Badge tone="orange">Gerekli</Badge>}
        >
          {!mapped && (
            <div className="mb-5">
              <Alert tone="info" title="Son bir adım kaldı">
                Feed&apos;i okutun, önerilen eşleştirmeyi kontrol edip kaydedin. Ardından “Şimdi içe aktar” ile ürünleri çekin.
              </Alert>
            </div>
          )}
          <MappingEditor supplier={supplier} />
        </Card>

        <Card title="Tedarikçi ayarları">
          <SupplierForm supplier={supplier} />
        </Card>

        <Card title="Tedarikçiyi sil" icon={AlertCircle} className="border-red-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-zinc-600">Tedarikçi, ürünleri ve bu ürünlere ait ilan kayıtları panelden silinir. Pazaryerindeki ilanlar etkilenmez.</p>
            <ActionForm action={deleteSupplier} submit={<><Trash2 aria-hidden />Sil</>} variant="danger" confirm="Tedarikçi, ürünleri ve ilan kayıtları silinecek. Emin misiniz?" inline>
              <input type="hidden" name="id" value={supplier.id} />
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
