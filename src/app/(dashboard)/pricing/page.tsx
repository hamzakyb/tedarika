import { Calculator as CalcIcon, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { PageHero, heroBtn } from "@/components/hero";
import { Coin, Tilt } from "@/components/three-d";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Checkbox, FormSection, Input, LinkButton, Select, cx } from "@/components/ui";
import { tl } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { MARKETPLACES, marketplaceLabel, type PricingRule } from "@/lib/types";
import { deleteRule, saveRule } from "../actions";
import { Calculator } from "./calculator";
import { CompetitionCard } from "./competition";

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const { supabase } = ctx;
  const [{ data: rulesData }, { data: suppliers }] = await Promise.all([
    supabase.from("pricing_rules").select("*").order("priority", { ascending: false }),
    supabase.from("suppliers").select("id, name"),
  ]);
  const rules = (rulesData ?? []) as PricingRule[];
  const editing = typeof sp.edit === "string" ? rules.find((r) => r.id === sp.edit) : undefined;
  const creating = sp.new === "1" || rules.length === 0;
  const showForm = Boolean(editing || creating);
  const supplierName = (id: string | null) => suppliers?.find((s) => s.id === id)?.name;

  return (
    <>
      <PageHero
        title="Fiyat Kuralları"
        description="Satış fiyatınız alış fiyatından otomatik hesaplanır. Bir ürüne birden fazla kural uyarsa önceliği en yüksek olan uygulanır."
        visual={<Coin size={100} />}
        actions={!showForm && <Link href="/pricing?new=1" className={heroBtn.primary}><Plus aria-hidden />Yeni kural</Link>}
        stats={[
          { label: "Aktif kural", value: rules.filter((r) => r.active).length },
          { label: "Ort. komisyon", value: rules.length ? rules.reduce((a, r) => a + Number(r.commission_rate), 0) / rules.length : 20, format: "pct", tone: "blue" },
          { label: "Ort. kâr oranı", value: rules.length ? rules.reduce((a, r) => a + Number(r.markup_rate), 0) / rules.length : 25, format: "pct", tone: "green" },
          { label: "Ort. kargo + masraf", value: rules.length ? rules.reduce((a, r) => a + Number(r.shipping_cost) + Number(r.extra_cost), 0) / rules.length : 0, format: "tl", tone: "orange" },
        ]}
      />

      {/* Formül */}
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/80 bg-surface px-5 py-4 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <span className="mr-2 font-medium text-zinc-900">Formül</span>
        <Chip>Alış + Kargo + Ek masraf</Chip>
        <Op>×</Op>
        <Chip>(1 + Kâr %)</Chip>
        <Op>÷</Op>
        <Chip>(1 − Komisyon %)</Chip>
        <Op>=</Op>
        <Chip strong>Satış fiyatı</Chip>
        <span className="w-full text-xs text-zinc-500 sm:ml-auto sm:w-auto">Minimum kâr tutmazsa fiyat yükseltilir · sonuç yukarı yuvarlanır</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {showForm ? (
            <Card
              title={editing ? `Kuralı düzenle: ${editing.name}` : "Yeni kural"}
              actions={rules.length > 0 && <Link href="/pricing" className="text-sm text-zinc-500 hover:text-zinc-900">Vazgeç</Link>}
            >
              <ActionForm action={saveRule} submit={editing ? "Değişiklikleri kaydet" : "Kuralı ekle"} key={editing?.id ?? "new"}>
                {editing && <input type="hidden" name="id" value={editing.id} />}
                <FormSection title="Kural" description="Kuralın adı ve hangi ürünlere uygulanacağı. Boş bırakılan alanlar “tümü” anlamına gelir.">
                  <Input wide label="Kural adı" name="name" required defaultValue={editing?.name ?? "Trendyol genel"} />
                  <Select label="Pazaryeri" name="marketplace" defaultValue={editing?.marketplace ?? ""}>
                    <option value="">Tüm pazaryerleri</option>
                    {MARKETPLACES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </Select>
                  <Select label="Tedarikçi" name="supplier_id" defaultValue={editing?.supplier_id ?? ""}>
                    <option value="">Tüm tedarikçiler</option>
                    {suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                  <Input wide label="Kategori adı içerir" name="category_contains" defaultValue={editing?.category_contains ?? ""} placeholder="ör. Kozmetik" />
                  <Input label="Alış fiyatı en az (₺)" name="min_cost" type="number" step="0.01" defaultValue={editing?.min_cost ?? ""} />
                  <Input label="Alış fiyatı en çok (₺)" name="max_cost" type="number" step="0.01" defaultValue={editing?.max_cost ?? ""} />
                </FormSection>
                <FormSection title="Maliyetler" description="Pazaryerinin kestiği komisyon ve her siparişte sizin ödediğiniz giderler.">
                  <Input label="Komisyon %" name="commission_rate" type="number" step="0.01" required defaultValue={editing?.commission_rate ?? 20} help="Kategorinizin Trendyol komisyonu" />
                  <Input label="Kargo ₺" name="shipping_cost" type="number" step="0.01" defaultValue={editing?.shipping_cost ?? 0} help="Sipariş başına kargo bedeli" />
                  <Input label="Ek masraf ₺" name="extra_cost" type="number" step="0.01" defaultValue={editing?.extra_cost ?? 0} help="Paketleme, hizmet bedeli vb." />
                </FormSection>
                <FormSection title="Kâr ve fiyat">
                  <Input label="Kâr oranı %" name="markup_rate" type="number" step="0.01" required defaultValue={editing?.markup_rate ?? 25} help="Maliyetin üzerine eklenir" />
                  <Input label="Minimum kâr ₺" name="min_profit" type="number" step="0.01" defaultValue={editing?.min_profit ?? 0} help="Ucuz ürünlerde kârı korur" />
                  <Input label="Üstü çizili fiyat farkı %" name="list_price_markup" type="number" step="0.01" defaultValue={editing?.list_price_markup ?? 0} help="İndirimli görünüm için" />
                  <Select label="Yuvarlama" name="rounding" defaultValue={editing?.rounding ?? "0.90"}>
                    <option value="0.90">x,90 (ör. 249,90)</option>
                    <option value="0.99">x,99 (ör. 249,99)</option>
                    <option value="integer">Tam sayı (ör. 250)</option>
                    <option value="none">Yuvarlama yok</option>
                  </Select>
                </FormSection>
                <FormSection title="Stok" description="Tedarikçide stok bitip siz satmaya devam etmeyin diye güvenlik payı.">
                  <Input label="Stok tamponu" name="stock_buffer" type="number" defaultValue={editing?.stock_buffer ?? 0} help="Tedarikçi stoğundan düşülecek adet" />
                  <Input label="Minimum stok" name="min_stock" type="number" defaultValue={editing?.min_stock ?? 1} help="Altında kalırsa stok 0 gönderilir" />
                </FormSection>
                <FormSection title="Öncelik">
                  <Input label="Öncelik" name="priority" type="number" defaultValue={editing?.priority ?? 0} help="Büyük sayı önce uygulanır" />
                  <div className="self-end pb-2"><Checkbox name="active" defaultChecked={editing?.active ?? true} label="Kural aktif" /></div>
                </FormSection>
              </ActionForm>
              {editing && (
                <div className="mt-6 flex items-center justify-between gap-4 border-t border-zinc-100 pt-5">
                  <span className="text-sm text-zinc-500">Kural silinirse ürünler bir sonraki uygun kurala göre fiyatlanır.</span>
                  <ActionForm action={deleteRule} submit={<><Trash2 aria-hidden />Kuralı sil</>} variant="danger" size="sm" confirm="Kural silinsin mi?" inline>
                    <input type="hidden" name="id" value={editing.id} />
                  </ActionForm>
                </div>
              )}
            </Card>
          ) : (
            <section aria-label="Kurallar" className="stagger space-y-3">
              {rules.map((r, i) => {
                const scope = [
                  r.marketplace && marketplaceLabel(r.marketplace),
                  supplierName(r.supplier_id),
                  r.category_contains && `Kategori: “${r.category_contains}”`,
                  (r.min_cost != null || r.max_cost != null) && `Alış ${r.min_cost ?? 0}–${r.max_cost ?? "∞"} ₺`,
                ].filter(Boolean) as string[];
                return (
                  <Tilt key={r.id} max={3}>
                  <article className={cx("card-spot animate-enter relative overflow-hidden rounded-xl border bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-md", r.active ? "border-zinc-200/80" : "border-dashed border-zinc-300 opacity-70")}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="tabular flex h-8 min-w-8 items-center justify-center rounded-lg bg-zinc-100 px-2 text-xs font-semibold text-zinc-600" title="Öncelik">{i + 1}</span>
                        <div>
                          <div className="flex items-center gap-2 font-semibold text-zinc-900">{r.name}{!r.active && <Badge>Pasif</Badge>}</div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {scope.length ? scope.map((s) => <Badge key={s} tone="blue" dot={false}>{s}</Badge>) : <Badge dot={false}>Tüm ürünler</Badge>}
                          </div>
                        </div>
                      </div>
                      <LinkButton href={`/pricing?edit=${r.id}`} variant="ghost" size="sm"><Pencil aria-hidden />Düzenle</LinkButton>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 text-sm sm:grid-cols-4">
                      <Metric label="Komisyon" value={`%${r.commission_rate}`} />
                      <Metric label="Kâr oranı" value={`%${r.markup_rate}`} />
                      <Metric label="Kargo + masraf" value={tl(Number(r.shipping_cost) + Number(r.extra_cost))} />
                      <Metric label="Min. kâr" value={tl(r.min_profit)} />
                    </dl>
                  </article>
                  </Tilt>
                );
              })}
              <p className="px-1 text-xs text-zinc-500">Hiçbir kurala uymayan ürünlerde varsayılan kullanılır: %20 komisyon, %25 kâr, kargo 0 ₺.</p>
            </section>
          )}
        </div>

        <Card title="Fiyat hesaplayıcı" icon={CalcIcon} description="Bir alış fiyatı girin, sonucu görün" className="h-fit lg:sticky lg:top-6">
          <Calculator rules={rules} />
        </Card>
      </div>

      {!showForm && (
        <div className="mt-6">
          <CompetitionCard ctx={ctx} rules={rules} />
        </div>
      )}
    </>
  );
}

function Chip({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <span className={cx("rounded-md px-2.5 py-1", strong ? "bg-brand-600 font-medium text-white" : "bg-zinc-100 text-zinc-700")}>{children}</span>;
}
function Op({ children }: { children: React.ReactNode }) {
  return <span className="text-zinc-400" aria-hidden>{children}</span>;
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="tabular mt-0.5 font-semibold text-zinc-900">{value}</dd>
    </div>
  );
}
