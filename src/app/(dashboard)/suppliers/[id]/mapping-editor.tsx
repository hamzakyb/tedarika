"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Alert, Badge, Button, cx } from "@/components/ui";
import type { FieldMapping, Supplier } from "@/lib/types";
import { previewFeed, saveMapping, type FeedPreview } from "../../actions";

type F = { key: keyof FieldMapping; label: string; help?: string; multi?: boolean };
const GROUPS: { title: string; tone: "red" | "orange" | "gray"; fields: F[] }[] = [
  {
    title: "Zorunlu",
    tone: "red",
    fields: [
      { key: "sku", label: "Stok kodu (SKU)", help: "Ürünü tekil tanımlayan kod" },
      { key: "title", label: "Ürün adı" },
      { key: "price", label: "Alış (bayi) fiyatı", help: "KDV dahil maliyet" },
    ],
  },
  {
    title: "Önerilen",
    tone: "orange",
    fields: [
      { key: "barcode", label: "Barkod" },
      { key: "stock", label: "Stok adedi" },
      { key: "brand", label: "Marka" },
      { key: "category", label: "Kategori", help: "Kategori eşleştirmede kullanılır" },
      { key: "images", label: "Görseller", multi: true },
      { key: "model_code", label: "Model / grup kodu", help: "Aynı koddaki ürünler tek ilanın varyantları olur" },
      { key: "size", label: "Beden / numara", help: "Varyant" },
      { key: "color", label: "Renk", help: "Varyant" },
    ],
  },
  {
    title: "İsteğe bağlı",
    tone: "gray",
    fields: [
      { key: "description", label: "Açıklama" },
      { key: "vat", label: "KDV oranı" },
      { key: "desi", label: "Desi" },
    ],
  },
];

export function MappingEditor({ supplier }: { supplier: Supplier }) {
  const [preview, run, loading] = useActionState<FeedPreview | null, FormData>(previewFeed, null);
  const current = supplier.field_mapping ?? {};
  const hasMapping = Object.keys(current).length > 0;
  const samples = preview?.keys ?? {};
  const keys = preview?.keys ? Object.keys(preview.keys) : [...new Set(Object.values(current).flatMap((v) => String(v).split(",")))];
  const [values, setValues] = useState<FieldMapping>(current);
  const source = hasMapping ? values : { ...(preview?.guess ?? {}), ...values };

  return (
    <div className="space-y-5">
      <form action={run} className="flex flex-wrap items-center gap-3 rounded-lg bg-zinc-50 p-4">
        <input type="hidden" name="feed_url" value={supplier.feed_url} />
        <input type="hidden" name="feed_format" value={supplier.feed_format} />
        <input type="hidden" name="item_path" value={supplier.item_path ?? ""} />
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-medium text-zinc-900">{preview?.ok ? `Feed okundu: ${preview.total} ürün` : "Feed'i okuyun"}</div>
          <div className="text-zinc-500">
            {preview?.ok
              ? `Ürün yolu: ${preview.detectedPath || "kök"} · alanlar ve örnek değerler aşağıda`
              : "Feed'deki alan adlarını ve örnek değerleri görmek için okutun. Türkçe alan adları otomatik eşleşir."}
          </div>
        </div>
        <Button type="submit" variant="secondary" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
          {loading ? "Okunuyor…" : preview ? "Yeniden oku" : "Feed'i oku"}
        </Button>
      </form>
      {preview && !preview.ok && <Alert tone="danger" title="Feed okunamadı">{preview.message}</Alert>}

      {keys.length > 0 && (
        <ActionForm action={saveMapping} submit="Eşleştirmeyi kaydet" key={preview?.total ?? "saved"}>
          <input type="hidden" name="id" value={supplier.id} />
          {preview?.detectedPath && <input type="hidden" name="item_path" value={preview.detectedPath} />}
          <div className="overflow-hidden rounded-lg border border-zinc-200">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  {g.title}
                </div>
                <div className="divide-y divide-zinc-100">
                  {g.fields.map((f) => {
                    const val = String(source[f.key] ?? "");
                    const sample = f.multi ? val.split(",").filter(Boolean).map((k) => samples[k]).filter(Boolean)[0] : samples[val];
                    return (
                      <div key={f.key} className="grid items-center gap-3 px-4 py-3 md:grid-cols-[220px_1fr_1fr]">
                        <div>
                          <div className="text-sm font-medium text-zinc-800">{f.label}</div>
                          {f.help && <div className="text-xs text-zinc-500">{f.help}</div>}
                        </div>
                        {f.multi ? (
                          <MultiKeySelect name={`map_${f.key}`} keys={keys} value={val} onChange={(v) => setValues((p) => ({ ...p, [f.key]: v }))} />
                        ) : (
                          <select
                            name={`map_${f.key}`}
                            value={val}
                            aria-label={f.label}
                            onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                            className={cx("h-9 w-full rounded-lg border bg-surface px-2.5 font-mono text-[13px]", !val && g.tone === "red" ? "border-red-300" : "border-zinc-300")}
                          >
                            <option value="">— eşleştirme yok —</option>
                            {keys.map((k) => <option key={k} value={k}>{k}</option>)}
                          </select>
                        )}
                        <div className="min-w-0 truncate text-sm text-zinc-500" title={sample}>
                          {sample ? <><span className="text-xs text-zinc-400">örnek: </span><span className="text-zinc-700">{sample}</span></> : val ? <span className="text-xs text-zinc-400">örnek görmek için feed&apos;i okuyun</span> : g.tone === "red" ? <Badge tone="red">Seçilmeli</Badge> : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </ActionForm>
      )}
    </div>
  );
}

function MultiKeySelect({ name, keys, value, onChange }: { name: string; keys: string[]; value: string; onChange: (v: string) => void }) {
  const selected = new Set(value.split(",").filter(Boolean));
  const toggle = (k: string) => {
    const next = new Set(selected);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    onChange([...next].join(","));
  };
  return (
    <details className="relative">
      <summary className="flex h-9 cursor-pointer list-none items-center rounded-lg border border-zinc-300 bg-surface px-2.5 font-mono text-[13px] text-zinc-800">
        <span className="truncate">{selected.size ? [...selected].join(", ") : "— seçin —"}</span>
      </summary>
      <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-zinc-200 bg-surface p-1 shadow-lg">
        {keys.map((k) => (
          <label key={k} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-zinc-50">
            <input type="checkbox" checked={selected.has(k)} onChange={() => toggle(k)} className="h-4 w-4 accent-brand-600" />
            <span className="font-mono text-xs">{k}</span>
          </label>
        ))}
      </div>
      <input type="hidden" name={name} value={value} />
    </details>
  );
}
