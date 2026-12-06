"use client";

import { Check, Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge, Button, cx } from "@/components/ui";
import type { AttributeValue, Brand, CategoryAttribute, CategoryNode } from "@/lib/marketplaces/types";
import type { CategoryMapping, CategoryMappingAttribute } from "@/lib/types";
import {
  loadCategoryAttributes,
  saveCategoryMapping,
  searchMarketplaceBrands,
  searchMarketplaceCategories,
} from "../actions";

type Attr = CategoryAttribute & { values: AttributeValue[] };

export function CategoryMapper({
  accountId,
  sourceCategory,
  existing,
  nextHref,
}: {
  accountId: string;
  sourceCategory: string;
  existing?: CategoryMapping;
  nextHref?: string | null;
}) {
  const router = useRouter();
  const lastPart = sourceCategory.split(" > ").pop() ?? sourceCategory;
  const [query, setQuery] = useState(lastPart);
  const [results, setResults] = useState<CategoryNode[] | null>(null);
  const [category, setCategory] = useState<{ id: number; name: string } | null>(
    existing ? { id: existing.marketplace_category_id, name: existing.marketplace_category_name ?? String(existing.marketplace_category_id) } : null,
  );
  const [attrs, setAttrs] = useState<Attr[] | null>(null);
  const [optionalCount, setOptionalCount] = useState(0);
  const [values, setValues] = useState<Record<number, CategoryMappingAttribute>>(
    Object.fromEntries((existing?.attributes ?? []).map((a) => [a.attributeId, a])),
  );
  const [brandQuery, setBrandQuery] = useState(existing?.default_brand_name ?? "");
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [brand, setBrand] = useState<Brand | null>(
    existing?.default_brand_id ? { id: existing.default_brand_id, name: existing.default_brand_name ?? "" } : null,
  );
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<void>) =>
    start(async () => {
      setMessage(null);
      try {
        await fn();
      } catch (e) {
        setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    });

  const pickCategory = (c: { id: number; name: string }) =>
    run(async () => {
      setCategory(c);
      setResults(null);
      const res = await loadCategoryAttributes(accountId, c.id);
      setAttrs(res.required);
      setOptionalCount(res.optionalCount);
    });

  const missing = (attrs ?? []).filter((a) => {
    const v = values[a.id];
    return !v || (v.attributeValueId == null && !v.customAttributeValue && !v.fromProduct);
  });

  const search = () => run(async () => setResults(await searchMarketplaceCategories(accountId, query)));
  const save = () =>
    run(async () => {
      const res = await saveCategoryMapping({
        accountId,
        sourceCategory,
        categoryId: category!.id,
        categoryName: category!.name,
        brandId: brand?.id ?? null,
        brandName: brand?.name ?? null,
        attributes: Object.values(values).filter((v) => (attrs ?? []).some((a) => a.id === v.attributeId) && (v.attributeValueId != null || v.customAttributeValue || v.fromProduct)),
      });
      if (res?.ok) {
        toast.success(res.message);
        if (nextHref) router.push(nextHref);
        else router.refresh();
      } else if (res) setMessage({ ok: false, text: res.message });
    });

  const inputCls = "h-9 w-full rounded-lg border border-zinc-300 bg-surface px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15";

  return (
    <div className="space-y-6">
      <Step n={1} title="Trendyol kategorisi" done={!!category}>
        {category && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <Check className="h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 flex-1 truncate">{category.name}</span> <span className="text-xs text-emerald-700">#{category.id}</span>
          </div>
        )}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input className={cx(inputCls, "pl-9")} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Kategori ara (ör. Tişört)" aria-label="Trendyol kategorisi ara" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
          </div>
          <Button type="button" variant="secondary" disabled={pending} onClick={search}>Ara</Button>
        </div>
        {results && (
          <ul className="mt-2 max-h-64 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
            {results.length ? results.map((c) => (
              <li key={c.id}>
                <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-brand-50" onClick={() => pickCategory({ id: c.id, name: c.path })}>
                  <span><span className="text-zinc-500">{c.path.split(" > ").slice(0, -1).join(" › ")} › </span><b className="font-medium text-zinc-900">{c.name}</b></span>
                  <span className="text-xs text-zinc-400">#{c.id}</span>
                </button>
              </li>
            )) : <li className="px-3 py-3 text-sm text-zinc-500">Sonuç yok. Daha genel bir kelime deneyin (yalnızca en alt kategoriler listelenir).</li>}
          </ul>
        )}
        {category && !attrs && (
          <Button type="button" variant="ghost" size="sm" className="mt-2" disabled={pending} onClick={() => pickCategory(category)}>Zorunlu özellikleri yükle</Button>
        )}
      </Step>

      <Step n={2} title="Zorunlu özellikler" done={!!attrs && missing.length === 0} disabled={!attrs} hint={attrs ? `Bu kategorideki tüm ürünlere uygulanır · ${optionalCount} isteğe bağlı özellik atlandı` : "Önce kategori seçin"}>
        {attrs && attrs.length === 0 && <p className="text-sm text-zinc-500">Bu kategoride zorunlu özellik yok.</p>}
        {attrs && attrs.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {attrs.map((a) => {
              const v = values[a.id];
              const ok = v && (v.attributeValueId != null || v.customAttributeValue || v.fromProduct);
              const isVariantLike = a.varianter || /renk|beden|numara|color|size/i.test(a.name);
              return (
                <label key={a.id} className="block">
                  <span className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-800">
                    {a.name}
                    {a.varianter && <Badge tone="yellow" dot={false}>varyant</Badge>}
                    {!ok && <span className="text-xs font-normal text-red-600">gerekli</span>}
                  </span>
                  <select
                    className={cx(inputCls, !ok && "border-red-300", v?.fromProduct && "border-sky-300 bg-sky-50/50")}
                    value={v?.fromProduct ? `__from_${v.fromProduct}` : v?.attributeValueId ?? (v?.customAttributeValue !== undefined ? "__custom" : "")}
                    onChange={(e) => {
                      const val = e.target.value;
                      setValues((prev) => ({
                        ...prev,
                        [a.id]: val === "__from_color" || val === "__from_size"
                          ? { attributeId: a.id, name: a.name, fromProduct: val === "__from_color" ? "color" : "size", allowCustom: a.allowCustom }
                          : val === "__custom"
                          ? { attributeId: a.id, name: a.name, customAttributeValue: "" }
                          : val === "" ? { attributeId: a.id, name: a.name }
                          : { attributeId: a.id, name: a.name, attributeValueId: Number(val), valueName: a.values.find((x) => x.id === Number(val))?.name },
                      }));
                    }}
                  >
                    <option value="">Seçin…</option>
                    {isVariantLike && (
                      <optgroup label="Her üründe farklı (varyant)">
                        <option value="__from_size">↳ Üründen al: beden / numara</option>
                        <option value="__from_color">↳ Üründen al: renk</option>
                      </optgroup>
                    )}
                    {a.values.length > 0 && (
                      <optgroup label="Tüm ürünlerde aynı değer">
                        {a.values.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </optgroup>
                    )}
                    {a.allowCustom && <option value="__custom">Serbest değer gir…</option>}
                  </select>
                  {v?.fromProduct && <span className="mt-1 block text-xs text-sky-700">Her ürünün feed&apos;deki {v.fromProduct === "size" ? "bedeni" : "rengi"} kullanılır ve Trendyol değeriyle eşleştirilir.</span>}
                  {(a.values.length === 0 || v?.customAttributeValue !== undefined) && a.allowCustom && (
                    <input className={cx(inputCls, "mt-1.5")} placeholder="Değer yazın" value={v?.customAttributeValue ?? ""} onChange={(e) => setValues((prev) => ({ ...prev, [a.id]: { attributeId: a.id, name: a.name, customAttributeValue: e.target.value } }))} />
                  )}
                </label>
              );
            })}
          </div>
        )}
      </Step>

      <Step n={3} title="Varsayılan marka" optional hint="Ürünün markası Trendyol'da bulunamazsa kullanılır">
        {brand && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <Check className="h-4 w-4" aria-hidden /> {brand.name} <span className="text-xs text-emerald-700">#{brand.id}</span>
            <button type="button" className="ml-auto text-xs underline" onClick={() => setBrand(null)}>kaldır</button>
          </div>
        )}
        <div className="flex gap-2">
          <input className={inputCls} value={brandQuery} onChange={(e) => setBrandQuery(e.target.value)} placeholder="Marka adı (büyük/küçük harf duyarlı)" aria-label="Marka ara" />
          <Button type="button" variant="secondary" disabled={pending} onClick={() => run(async () => setBrands(await searchMarketplaceBrands(accountId, brandQuery)))}>Ara</Button>
        </div>
        {brands && (
          <div className="mt-2 flex flex-wrap gap-2">
            {brands.length ? brands.slice(0, 30).map((b) => (
              <button key={b.id} type="button" className="rounded-full border border-zinc-300 px-3 py-1 text-sm hover:border-brand-400 hover:bg-brand-50" onClick={() => { setBrand(b); setBrands(null); }}>{b.name}</button>
            )) : <span className="text-sm text-zinc-500">Marka bulunamadı</span>}
          </div>
        )}
      </Step>

      <div className="flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-5">
        <Button type="button" disabled={pending || !category || !attrs || missing.length > 0} onClick={save}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
          {nextHref ? "Kaydet ve sıradakine geç" : "Eşleştirmeyi kaydet"}
        </Button>
        {missing.length > 0 && <span className="text-sm text-amber-700">{missing.length} zorunlu özellik eksik</span>}
        {message && !message.ok && <span className="text-sm text-red-700">{message.text}</span>}
      </div>
    </div>
  );
}

function Step({ n, title, hint, done, disabled, optional, children }: { n: number; title: string; hint?: string; done?: boolean; disabled?: boolean; optional?: boolean; children: React.ReactNode }) {
  return (
    <section className={cx("flex gap-4", disabled && "opacity-50")}>
      <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", done ? "bg-emerald-500 text-white" : "bg-ink text-on-ink")}>
        {done ? <Check className="h-4 w-4" aria-hidden /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-zinc-900">{title} {optional && <span className="font-normal text-zinc-400">· isteğe bağlı</span>}</h3>
        {hint && <p className="mb-3 mt-0.5 text-xs text-zinc-500">{hint}</p>}
        {!hint && <div className="mb-3" />}
        {!disabled && children}
      </div>
    </section>
  );
}
