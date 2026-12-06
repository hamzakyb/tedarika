import { FileText, Package, SearchX, ShoppingBag, Truck } from "lucide-react";
import Link from "next/link";
import { PageHero } from "@/components/hero";
import { BoxStack } from "@/components/three-d";
import { Card, EmptyState, Thumb } from "@/components/ui";
import { searchAll, type SearchHit } from "@/lib/search";
import { requireUser } from "@/lib/supabase/server";

const GROUPS: { type: SearchHit["type"]; label: string; icon: typeof FileText }[] = [
  { type: "order", label: "Siparişler", icon: ShoppingBag },
  { type: "product", label: "Ürünler", icon: Package },
  { type: "supplier", label: "Tedarikçiler", icon: Truck },
  { type: "page", label: "Sayfalar", icon: FileText },
];

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const { supabase } = await requireUser();
  const hits = await searchAll(supabase, q, 30);

  return (
    <>
      <PageHero
        accent="violet"
        title={q ? `“${q}” için sonuçlar` : "Arama"}
        description="Ürün adı, stok kodu, barkod, marka, sipariş numarası, müşteri adı veya tedarikçi adıyla arayın."
        stats={GROUPS.map((g) => ({ label: g.label, value: hits.filter((h) => h.type === g.type).length }))}
        visual={<BoxStack size={104} />}
      />
      {hits.length === 0 ? (
        <Card><EmptyState icon={SearchX} title={q.length < 2 ? "Aramak için en az 2 karakter yazın" : "Sonuç bulunamadı"} description="Üstteki arama kutusunu kullanın (⌘K / Ctrl+K)." /></Card>
      ) : (
        <div className="stagger grid gap-6 lg:grid-cols-2">
          {GROUPS.map((g) => {
            const list = hits.filter((h) => h.type === g.type);
            if (!list.length) return null;
            return (
              <Card key={g.type} title={g.label} icon={g.icon} description={`${list.length} sonuç`} flush>
                <ul className="stagger divide-y divide-zinc-100">
                  {list.map((h) => (
                    <li key={h.id}>
                      <Link href={h.href} className="flex items-center gap-3 px-5 py-3 transition hover:bg-zinc-50">
                        {h.type === "product" ? <Thumb src={h.image} size={40} /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-500"><g.icon className="h-4 w-4" aria-hidden /></span>}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-zinc-900">{h.title}</span>
                          {h.subtitle && <span className="block truncate text-xs text-zinc-500">{h.subtitle}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
