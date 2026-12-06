import { RefreshCw, Swords, Trophy, Undo2 } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, TBody, THead, Table, Td, Th, Thumb, cx } from "@/components/ui";
import { relativeTime, tl } from "@/lib/format";
import { minimumPrice, pickRule } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import type { Ctx } from "@/lib/supabase/server";
import type { Marketplace, PricingRule, Product } from "@/lib/types";
import { setAutoPrice, startJob } from "../feature-actions";

type Row = {
  id: string;
  account_id: string;
  marketplace: string;
  sale_price: number | null;
  auto_price: number | null;
  price_locked: boolean;
  buybox_price: number | null;
  buybox_order: number | null;
  buybox_multiple: boolean | null;
  buybox_checked_at: string | null;
  products: Pick<Product, "id" | "title" | "images" | "cost_price" | "supplier_id" | "category_name" | "stock">;
};

/** Trendyol buybox bilgisine göre rekabet tablosu ve fiyat önerileri. */
export async function CompetitionCard({ ctx, rules }: { ctx: Ctx; rules: PricingRule[] }) {
  const settings = await getSettings(ctx.supabase, ctx.userId);
  const [{ data }, { data: accounts }] = await Promise.all([
    ctx.supabase
      .from("listings")
      .select("id, account_id, marketplace, sale_price, auto_price, price_locked, buybox_price, buybox_order, buybox_multiple, buybox_checked_at, products!inner(id, title, images, cost_price, supplier_id, category_name, stock)")
      .eq("status", "active")
      .not("buybox_checked_at", "is", null)
      .limit(500),
    ctx.supabase.from("marketplace_accounts").select("id").eq("active", true).eq("marketplace", "trendyol"),
  ]);
  const rows = ((data ?? []) as unknown as Row[]).map((r) => {
    const rule = pickRule(rules, r.products, r.marketplace as Marketplace);
    const floor = minimumPrice(r.products.cost_price, rule);
    const losing = (r.buybox_order ?? 1) > 1;
    const target = r.buybox_price != null ? Math.round((Number(r.buybox_price) - Number(settings.buybox_step)) * 100) / 100 : null;
    const suggestion = losing && target != null && target >= floor ? target : null;
    return { ...r, floor, losing, suggestion };
  });
  rows.sort((a, b) => Number(b.losing) - Number(a.losing));
  const losing = rows.filter((r) => r.losing);
  const lastCheck = rows.map((r) => r.buybox_checked_at).sort().at(-1);

  return (
    <Card
      title="Rekabet (Buybox)"
      icon={Swords}
      description={rows.length ? `${rows.length} ilan · ${losing.length} ilanda rakip önde · son kontrol ${relativeTime(lastCheck)}` : "Trendyol'da aynı ürünü satan rakiplere göre konumunuz"}
      flush
      actions={
        accounts?.[0] && (
          <ActionForm action={startJob} submit={<><RefreshCw aria-hidden />Şimdi kontrol et</>} variant="secondary" size="sm" inline>
            <input type="hidden" name="kind" value="buybox_check" />
            <input type="hidden" name="accountId" value={accounts[0].id} />
          </ActionForm>
        )
      }
    >
      {rows.length ? (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 px-5 py-3 text-sm">
            <Badge tone={settings.buybox_auto ? "green" : "gray"}>{settings.buybox_auto ? "Otomatik fiyat açık" : "Otomatik fiyat kapalı — öneriler elle uygulanır"}</Badge>
            <span className="text-zinc-500">Öneri: rakip − {tl(settings.buybox_step)}, minimum kâr tabanının altına inmez.</span>
            <Link href="/settings" className="ml-auto text-brand-700 hover:underline">Ayarlar</Link>
          </div>
          <Table>
            <THead>
              <tr>
                <Th>Ürün</Th>
                <Th>Durum</Th>
                <Th className="text-right">Sizin fiyat</Th>
                <Th className="text-right">Rakip</Th>
                <Th className="text-right">Taban</Th>
                <Th className="text-right">Öneri</Th>
                <Th />
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <tr key={r.id} className={cx("hover:bg-zinc-50", r.losing && "bg-orange-50/30")}>
                  <Td>
                    <Link href={`/products/${r.products.id}`} className="flex max-w-xs items-center gap-3 hover:text-brand-700">
                      <Thumb src={r.products.images?.[0]} size={36} />
                      <span className="truncate">{r.products.title}</span>
                    </Link>
                  </Td>
                  <Td>
                    {r.losing ? <Badge tone="orange">{r.buybox_order}. sırada</Badge> : r.buybox_multiple ? <Badge tone="green"><Trophy className="h-3 w-3" aria-hidden />Buybox sizde</Badge> : <Badge>Tek satıcı</Badge>}
                  </Td>
                  <Td className="tabular text-right font-medium text-zinc-900">
                    {tl(r.sale_price)}
                    {r.auto_price && <div className="text-xs font-normal text-violet-700">rekabet fiyatı</div>}
                  </Td>
                  <Td className={cx("tabular text-right", r.losing ? "font-medium text-orange-700" : "text-zinc-500")}>{tl(r.buybox_price)}</Td>
                  <Td className="tabular text-right text-zinc-500">{tl(r.floor)}</Td>
                  <Td className="tabular text-right">
                    {r.suggestion ? <span className="font-semibold text-emerald-700">{tl(r.suggestion)}</span> : r.losing ? <span className="text-xs text-red-600">Taban altında — rekabet edilemez</span> : "—"}
                  </Td>
                  <Td className="text-right">
                    {r.price_locked ? (
                      <span className="text-xs text-zinc-400">Fiyat sabit</span>
                    ) : r.suggestion ? (
                      <ActionForm action={setAutoPrice} submit="Uygula" size="sm" inline>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="price" value={String(r.suggestion)} />
                      </ActionForm>
                    ) : r.auto_price ? (
                      <ActionForm action={setAutoPrice} submit={<><Undo2 aria-hidden />Kural fiyatı</>} variant="ghost" size="sm" inline>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="price" value="" />
                      </ActionForm>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </TBody>
          </Table>
          {losing.filter((r) => r.suggestion && !r.price_locked).length > 1 && (
            <div className="border-t border-zinc-100 px-5 py-3">
              <ActionForm action={setAutoPrice} submit={`Tüm önerileri uygula (${losing.filter((r) => r.suggestion && !r.price_locked).length})`} size="sm" inline confirm="Önerilen rekabet fiyatları uygulanıp pazaryerine gönderilsin mi?">
                {losing.filter((r) => r.suggestion && !r.price_locked).map((r) => (
                  <span key={r.id}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name={`price_${r.id}`} value={String(r.suggestion)} />
                  </span>
                ))}
              </ActionForm>
            </div>
          )}
        </>
      ) : (
        <EmptyState icon={Swords} title="Henüz rekabet verisi yok" description="“Şimdi kontrol et” ile satıştaki ilanlarınızın buybox durumunu çekin. Otomatik senkronda da kontrol edilir." />
      )}
    </Card>
  );
}
