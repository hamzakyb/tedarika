"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { importProductsCsv } from "../feature-actions";

/** Excel'de düzenlenmiş ürün listesini (CSV) geri yükler. */
export function ImportCsvForm({ compact }: { compact?: boolean }) {
  const [name, setName] = useState<string | null>(null);
  return (
    <ActionForm action={importProductsCsv} submit={<><Upload aria-hidden />Yükle</>} variant="secondary" size="sm" inline={compact} className={compact ? "" : "space-y-3"}>
      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm text-zinc-600 transition hover:border-brand-400 hover:bg-brand-50/40">
        <Upload className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
        <span className="truncate">{name ?? "CSV dosyası seç (Excel'den “CSV UTF-8” olarak kaydedin)"}</span>
        <input type="file" name="file" accept=".csv,text/csv" required className="sr-only" onChange={(e) => setName(e.target.files?.[0]?.name ?? null)} />
      </label>
      {!compact && <p className="text-xs text-zinc-500">Sütunlar: barkod veya stok_kodu, satis_fiyati, sabit_fiyat (E/H), aktif (E/H). Dışa aktarılan dosyayı düzenleyip yükleyebilirsiniz.</p>}
    </ActionForm>
  );
}
