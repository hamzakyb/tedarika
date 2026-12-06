import { CheckCircle2, GitMerge, Store } from "lucide-react";
import Link from "next/link";
import { PageHero } from "@/components/hero";
import { PuzzleCube } from "@/components/three-d";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Progress, Tabs, cx } from "@/components/ui";
import { num } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { CategoryMapping } from "@/lib/types";
import { deleteCategoryMapping } from "../actions";
import { CategoryMapper } from "./mapper";

export default async function CategoriesPage({ searchParams }: PageProps<"/categories">) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const { data: accounts } = await supabase.from("marketplace_accounts").select("id, name, marketplace").eq("marketplace", "trendyol").order("created_at");
  const accountId = typeof sp.account === "string" ? sp.account : accounts?.[0]?.id;
  const view = typeof sp.view === "string" ? sp.view : "pending";

  if (!accounts?.length || !accountId) {
    return (
      <>
        <PageHeader title="Kategori Eşleştirme" />
        <Card><EmptyState icon={Store} title="Önce bir Trendyol hesabı bağlayın" description="Kategoriler, bağlı hesabınızın Trendyol kategori ağacından seçilir." action={<LinkButton href="/marketplaces/new">Hesap bağla</LinkButton>} /></Card>
      </>
    );
  }

  const [{ data: cats }, { data: maps }] = await Promise.all([
    supabase.from("product_category_counts").select("category_name, product_count, in_stock").order("product_count", { ascending: false }).limit(2000),
    supabase.from("category_mappings").select("*").eq("account_id", accountId),
  ]);
  const mappings = new Map(((maps ?? []) as CategoryMapping[]).map((m) => [m.source_category, m]));
  const all = cats ?? [];
  const pendingCats = all.filter((c) => !mappings.has(c.category_name));
  const doneCats = all.filter((c) => mappings.has(c.category_name));
  const list = view === "done" ? doneCats : view === "all" ? all : pendingCats;

  const source = typeof sp.source === "string" ? sp.source : view === "pending" ? pendingCats[0]?.category_name ?? null : null;
  const href = (p: Record<string, string>) => `/categories?${new URLSearchParams({ account: accountId, view, ...p })}`;
  const nextPending = pendingCats.find((c) => c.category_name !== source)?.category_name;
  const selected = source ? mappings.get(source) : undefined;

  return (
    <>
      <PageHero
        accent="violet"
        title="Kategori Eşleştirme"
        description="Tedarikçinizin kategorilerini Trendyol kategorilerine bağlayın. Her kategori bir kez eşleştirilir, içindeki tüm ürünlere uygulanır."
        visual={<PuzzleCube size={104} />}
        stats={[
          { label: "Kategori", value: all.length },
          { label: "Eşleşti", value: doneCats.length, tone: "green" },
          { label: "Bekliyor", value: pendingCats.length, tone: pendingCats.length ? "orange" : undefined },
          { label: "Tamamlanma", value: all.length ? (doneCats.length / all.length) * 100 : 0, format: "pct", tone: "blue" },
        ]}
        actions={
          accounts.length > 1 && (
            <div className="flex rounded-lg bg-white/10 p-0.5 ring-1 ring-white/15">
              {accounts.map((a) => (
                <Link key={a.id} href={`/categories?account=${a.id}`} className={cx("rounded-md px-3 py-1.5 text-sm", a.id === accountId ? "bg-white font-medium text-[#18181b]" : "text-white/70 hover:bg-white/10")}>{a.name}</Link>
              ))}
            </div>
          )
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-zinc-200/80 bg-surface px-5 py-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="min-w-48 flex-1">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="font-medium text-zinc-900">{doneCats.length} / {all.length} kategori eşleştirildi</span>
            <span className="tabular text-zinc-500">{all.length ? Math.round((doneCats.length / all.length) * 100) : 0}%</span>
          </div>
          <Progress value={doneCats.length} max={all.length} tone={pendingCats.length ? "brand" : "green"} label="Eşleştirme ilerlemesi" />
        </div>
        {pendingCats.length === 0 && all.length > 0 && <Badge tone="green">Tamamlandı</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card flush className="h-fit lg:col-span-2">
          <div className="px-4 pt-1">
            <Tabs
              className="border-b-0"
              items={[
                { href: href({ view: "pending", source: "" }), label: "Bekleyen", count: pendingCats.length, active: view === "pending", tone: "orange" },
                { href: href({ view: "done", source: "" }), label: "Eşleşen", count: doneCats.length, active: view === "done" },
                { href: href({ view: "all", source: "" }), label: "Tümü", active: view === "all" },
              ]}
            />
          </div>
          <div className="border-t border-zinc-200" />
          {list.length ? (
            <ul className="max-h-[65vh] divide-y divide-zinc-100 overflow-y-auto">
              {list.map((c) => {
                const parts = c.category_name.split(" > ");
                const active = c.category_name === source;
                const m = mappings.get(c.category_name);
                return (
                  <li key={c.category_name}>
                    <Link href={href({ source: c.category_name })} className={cx("flex items-center gap-3 px-4 py-3 transition", active ? "bg-brand-50" : "hover:bg-zinc-50")} aria-current={active ? "true" : undefined}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs text-zinc-500">{parts.slice(0, -1).join(" › ") || "—"}</span>
                        <span className={cx("block truncate text-sm", active ? "font-semibold text-brand-800" : "font-medium text-zinc-900")}>{parts.at(-1)}</span>
                        {m && <span className="block truncate text-xs text-emerald-700">→ {m.marketplace_category_name}</span>}
                      </span>
                      <span className="tabular shrink-0 text-xs text-zinc-500">{num(c.product_count)} ürün</span>
                      {m ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Eşleşti" /> : <span className="h-2 w-2 shrink-0 rounded-full bg-orange-500" aria-label="Bekliyor" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon={view === "pending" ? CheckCircle2 : GitMerge} title={view === "pending" ? "Bekleyen kategori yok" : "Kayıt yok"} description={view === "pending" && all.length ? "Tüm kategoriler eşleştirildi. Artık ürünleri gönderebilirsiniz." : all.length ? undefined : "Kategorisi olan ürün yok. Tedarikçi alan eşleştirmesinde “Kategori” alanını seçin."} action={view === "pending" && all.length ? <LinkButton href="/products?listing=mapping" size="sm">Bekleyen ürünlere git</LinkButton> : undefined} />
          )}
        </Card>

        <Card
          className="h-fit lg:col-span-3"
          title={source ? source.split(" > ").at(-1) : "Eşleştirme"}
          description={source ? source : undefined}
          actions={selected ? <Badge tone="green">Eşleşti</Badge> : source ? <Badge tone="orange">Bekliyor</Badge> : undefined}
        >
          {source ? (
            <>
              <CategoryMapper key={`${accountId}-${source}`} accountId={accountId} sourceCategory={source} existing={selected} nextHref={view === "pending" && nextPending ? href({ source: nextPending }) : null} />
              {selected && (
                <div className="mt-6 flex items-center justify-between gap-4 border-t border-zinc-100 pt-4">
                  <span className="text-sm text-zinc-500">Eşleştirmeyi kaldırırsanız bu kategorideki yeni ürünler gönderilemez.</span>
                  <ActionForm action={deleteCategoryMapping} submit="Eşleştirmeyi kaldır" variant="danger" size="sm" inline>
                    <input type="hidden" name="id" value={selected.id} />
                  </ActionForm>
                </div>
              )}
            </>
          ) : (
            <EmptyState icon={GitMerge} title="Soldan bir kategori seçin" />
          )}
        </Card>
      </div>
    </>
  );
}
