import { Plus, Store } from "lucide-react";
import { PageHero, heroBtn } from "@/components/hero";
import { Storefront, Tilt } from "@/components/three-d";
import Link from "next/link";
import { Badge, Card, EmptyState, LinkButton, cx } from "@/components/ui";
import { num, relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { MARKETPLACE_COLOR } from "@/lib/tones";
import { MARKETPLACES, marketplaceLabel, type MarketplaceAccount } from "@/lib/types";

const ACCOUNT_COLUMNS = "id, user_id, marketplace, name, seller_id, environment, settings, active, last_order_sync_at";

const SUPPORT = [
  { id: "trendyol", tone: "green" as const, label: "Tam destek", text: "Ürün gönderme, onay takibi, fiyat/stok, sipariş çekme, kategori/özellik eşleştirme." },
  { id: "hepsiburada", tone: "yellow" as const, label: "Beta", text: "Fiyat/stok ve sipariş çekme. Ürünleri HB panelinde katalogdan eşleştirin (stok kodu = barkod)." },
  { id: "n11", tone: "yellow" as const, label: "Beta", text: "Sipariş çekme ve fiyat/stok gönderimi (REST API). Ürünleri n11 panelinde açın; eşleşme stok kodu = barkod." },
  { id: "ciceksepeti", tone: "gray" as const, label: "Yakında", text: "Hesap eklenebilir; resmî API dokümanı doğrulanınca bağlanacak." },
  { id: "amazon", tone: "gray" as const, label: "Yakında", text: "Selling Partner API geliştirici kaydı ve uygulama onayı gerektiriyor." },
];

export default async function MarketplacesPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("marketplace_accounts").select(ACCOUNT_COLUMNS).order("created_at");
  const accounts = (data ?? []) as MarketplaceAccount[];
  const stats = await Promise.all(
    accounts.map(async (a) => {
      const [active, problem] = await Promise.all([
        supabase.from("listings").select("id", { count: "exact", head: true }).eq("account_id", a.id).eq("status", "active"),
        supabase.from("listings").select("id", { count: "exact", head: true }).eq("account_id", a.id).in("status", ["error", "rejected"]),
      ]);
      return { active: active.count ?? 0, problem: problem.count ?? 0 };
    }),
  );

  return (
    <>
      <PageHero
        accent="blue"
        title="Pazaryerleri"
        description="Bağlı mağazalarınız. Her hesap için fiyat/stok gönderimi ve sipariş çekme ayrı yönetilir."
        visual={<Storefront size={110} />}
        actions={<Link href="/marketplaces/new" className={heroBtn.primary}><Plus aria-hidden />Hesap bağla</Link>}
        stats={[
          { label: "Bağlı mağaza", value: accounts.filter((a) => a.active).length },
          { label: "Satıştaki ilan", value: stats.reduce((a, x) => a + x.active, 0), tone: "green" },
          { label: "Sorunlu ilan", value: stats.reduce((a, x) => a + x.problem, 0), tone: stats.some((x) => x.problem) ? "red" : undefined },
        ]}
      />

      {accounts.length ? (
        <div className="stagger mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((a, i) => (
            <Tilt key={a.id} max={4}>
            <Link href={`/marketplaces/${a.id}`} className="card-spot animate-enter group relative block h-full overflow-hidden rounded-xl border border-zinc-200/80 bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-zinc-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={cx("flex h-10 w-10 items-center justify-center rounded-lg text-sm font-bold uppercase text-white", MARKETPLACE_COLOR[a.marketplace])}>{marketplaceLabel(a.marketplace).slice(0, 1)}</span>
                  <div>
                    <div className="font-semibold text-zinc-900 group-hover:text-brand-700">{a.name}</div>
                    <div className="text-xs text-zinc-500">{marketplaceLabel(a.marketplace)} · ID {a.seller_id}</div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {a.active ? <Badge tone="green">Bağlı</Badge> : <Badge>Pasif</Badge>}
                  {a.environment === "stage" && <Badge tone="blue">Test ortamı</Badge>}
                </div>
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-zinc-100 pt-4 text-sm">
                <div><dt className="text-xs text-zinc-500">Satışta</dt><dd className="tabular mt-0.5 font-semibold text-zinc-900">{num(stats[i].active)}</dd></div>
                <div><dt className="text-xs text-zinc-500">Sorunlu</dt><dd className={cx("tabular mt-0.5 font-semibold", stats[i].problem ? "text-red-700" : "text-zinc-900")}>{num(stats[i].problem)}</dd></div>
                <div><dt className="text-xs text-zinc-500">Sipariş senkronu</dt><dd className="mt-0.5 text-zinc-700">{relativeTime(a.last_order_sync_at)}</dd></div>
              </dl>
            </Link>
            </Tilt>
          ))}
        </div>
      ) : (
        <Card className="mb-8">
          <EmptyState icon={Store} title="Henüz bağlı mağaza yok" description="Trendyol satıcı panelinizdeki entegrasyon bilgileriyle mağazanızı bağlayın." action={<LinkButton href="/marketplaces/new"><Plus aria-hidden />Hesap bağla</LinkButton>} />
        </Card>
      )}

      <Card title="Desteklenen pazaryerleri" flush>
        <ul className="divide-y divide-zinc-100">
          {SUPPORT.map((s) => (
            <li key={s.id} className="flex items-start gap-4 px-5 py-4">
              <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white", MARKETPLACE_COLOR[s.id])}>{(MARKETPLACES.find((m) => m.id === s.id)?.label ?? s.id).slice(0, 1)}</span>
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex items-center gap-2 font-medium text-zinc-900">{marketplaceLabel(s.id)} <Badge tone={s.tone}>{s.label}</Badge></div>
                <p className="mt-0.5 text-zinc-500">{s.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
