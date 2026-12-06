import { Storefront } from "@/components/three-d";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Clock, Download, GitMerge, PlugZap, RefreshCw, Trash2, type LucideIcon } from "lucide-react";
import { RankedBars } from "@/components/charts";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, Stat, cx } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { marketplaceLabel, type MarketplaceAccount } from "@/lib/types";
import { deleteAccount, runAccountJob, testAccount } from "../../actions";
import { AccountForm } from "../account-form";
import { MARKETPLACE_COLOR } from "@/lib/tones";

export default async function AccountPage({ params }: PageProps<"/marketplaces/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("marketplace_accounts")
    .select("id, user_id, marketplace, name, seller_id, environment, settings, active, last_order_sync_at")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const account = data as MarketplaceAccount;
  const count = (status: string[]) => supabase.from("listings").select("id", { count: "exact", head: true }).eq("account_id", id).in("status", status);
  const [active, pending, problem, mapping] = await Promise.all([
    count(["active"]),
    count(["submitted", "pending_approval"]),
    count(["error", "rejected"]),
    count(["needs_mapping"]),
  ]);
  const isTrendyol = account.marketplace === "trendyol";

  return (
    <>
      <PageHeader
        visual={<Storefront size={76} />}
        breadcrumbs={[{ href: "/marketplaces", label: "Pazaryerleri" }]}
        title={
          <span className="flex items-center gap-3">
            <span className={cx("flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold text-white", MARKETPLACE_COLOR[account.marketplace])}>{marketplaceLabel(account.marketplace).slice(0, 1)}</span>
            {account.name}
          </span>
        }
        meta={
          <>
            {account.active ? <Badge tone="green">Bağlı</Badge> : <Badge>Pasif</Badge>}
            <span className="text-sm text-zinc-500">{marketplaceLabel(account.marketplace)} · Satıcı ID <span className="font-mono">{account.seller_id}</span></span>
          </>
        }
        actions={
          <ActionForm action={testAccount} submit={<><PlugZap aria-hidden />Bağlantıyı test et</>} variant="secondary" inline>
            <input type="hidden" name="id" value={id} />
          </ActionForm>
        }
      />

      <div className="stagger mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Satışta" count={{ value: active.count ?? 0 }} tone="green" icon={CheckCircle2} href="/products?listing=active" />
        <Stat label="Onay bekliyor" count={{ value: pending.count ?? 0 }} icon={Clock} href="/products?listing=pending" />
        <Stat label="Eşleştirme bekliyor" count={{ value: mapping.count ?? 0 }} icon={GitMerge} tone={(mapping.count ?? 0) ? "orange" : undefined} href="/products?listing=mapping" />
        <Stat label="Hatalı / reddedilen" count={{ value: problem.count ?? 0 }} icon={AlertTriangle} tone={(problem.count ?? 0) ? "red" : undefined} href="/products?listing=problem" />
      </div>

      <Card title="İlan dağılımı" description="Bu hesaptaki ilanların durumu" className="mb-6">
        <RankedBars
          color="var(--series-blue)"
          empty="Bu hesapta henüz ilan yok"
          items={[
            { key: "active", label: "Satışta", value: active.count ?? 0, href: "/products?listing=active" },
            { key: "pending", label: "Onay bekliyor", value: pending.count ?? 0, href: "/products?listing=pending" },
            { key: "mapping", label: "Eşleştirme bekliyor", value: mapping.count ?? 0, href: "/products?listing=mapping" },
            { key: "problem", label: "Hatalı / reddedilen", value: problem.count ?? 0, href: "/products?listing=problem" },
          ].filter((i) => i.value > 0).sort((a, b) => b.value - a.value)}
        />
      </Card>

      <Card title="Senkronizasyon" description="Bunlar otomatik olarak da çalışır; beklemek istemiyorsanız elle başlatın." className="mb-6" flush>
        <ul className="divide-y divide-zinc-100">
          <Job icon={Download} title="Siparişleri çek" text={`Yeni ve güncellenen siparişleri alır. Son çekim: ${relativeTime(account.last_order_sync_at)}.`}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="job" value="orders" />
            <select name="days" aria-label="Zaman aralığı" className="h-8 rounded-lg border border-zinc-300 bg-surface px-2 text-[13px]">
              <option value="">Son çekimden beri</option>
              <option value="3">Son 3 gün</option>
              <option value="14">Son 14 gün</option>
              <option value="30">Son 30 gün</option>
            </select>
          </Job>
          <Job icon={RefreshCw} title="Fiyat ve stok gönder" text="Tedarikçi stoğu ve fiyat kurallarına göre değişen ilanları günceller.">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="job" value="priceStock" />
            <label className="flex items-center gap-1.5 text-[13px] text-zinc-600"><input type="checkbox" name="force" className="h-4 w-4 accent-brand-600" />Tümünü gönder</label>
          </Job>
          {isTrendyol && (
            <Job icon={ClipboardCheck} title="Onay durumlarını kontrol et" text="Gönderilen ürünlerin onaylanıp onaylanmadığını ve red sebeplerini çeker.">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="job" value="status" />
            </Job>
          )}
        </ul>
      </Card>

      <Card title="Hesap ayarları" className="mb-6"><AccountForm account={account} /></Card>

      <Card title="Hesabı kaldır" className="border-red-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-zinc-600">Hesap, ilan kayıtları, kategori eşleştirmeleri ve siparişleri panelden silinir. Pazaryerindeki ürünleriniz etkilenmez.</p>
          <ActionForm action={deleteAccount} submit={<><Trash2 aria-hidden />Hesabı kaldır</>} variant="danger" confirm="Hesap ve ilgili kayıtlar panelden silinecek. Emin misiniz?" inline>
            <input type="hidden" name="id" value={id} />
          </ActionForm>
        </div>
      </Card>
    </>
  );
}

function Job({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600"><Icon className="h-4 w-4" aria-hidden /></span>
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-medium text-zinc-900">{title}</div>
        <div className="text-zinc-500">{text}</div>
      </div>
      <ActionForm action={runAccountJob} submit="Başlat" variant="secondary" size="sm" inline>{children}</ActionForm>
    </li>
  );
}
