"use client";

import { ArrowRight, Send, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Badge, TBody, THead, Table, Td, Th, Thumb, cx } from "@/components/ui";
import { num, tl } from "@/lib/format";
import { statusTone } from "@/lib/tones";
import { LISTING_STATUS_LABEL, type ListingStatus } from "@/lib/types";
import { sendProducts } from "../actions";
import { bulkOptimize } from "../feature-actions";

export type Row = {
  id: string;
  title: string;
  image: string | null;
  sku: string;
  brand: string | null;
  category: string | null;
  supplier: string;
  cost: number;
  stock: number;
  active: boolean;
  price: number;
  profit: number;
  margin: number;
  variant: string | null;
  aiReady: boolean;
  listings: { account: string; status: ListingStatus; error: string | null }[];
};

export function ProductTable({ rows, accounts }: { rows: Row[]; accounts: { id: string; name: string }[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const all = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      {/* Mobil: kart listesi */}
      <div className="md:hidden">
        <label className="flex items-center gap-2.5 border-b border-zinc-100 px-4 py-2.5 text-sm text-zinc-600">
          <input type="checkbox" className="h-4 w-4 rounded accent-brand-600" checked={all} onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))} />
          Sayfadaki tümünü seç
        </label>
        <ul className="stagger divide-y divide-zinc-100">
          {rows.map((r) => (
            <li key={r.id} className={cx("relative flex gap-3 px-4 py-3.5 transition-colors", selected.has(r.id) ? "bg-brand-50/60" : "active:bg-zinc-50")}>
              <input type="checkbox" aria-label={`${r.title} seç`} className="relative z-10 mt-1 h-5 w-5 shrink-0 rounded accent-brand-600" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
              <Thumb src={r.image} size={56} />
              <div className="min-w-0 flex-1">
                <Link href={`/products/${r.id}`} className="line-clamp-2 text-sm font-medium leading-snug text-zinc-900 after:absolute after:inset-0 after:content-['']">{r.title}</Link>
                <div className="mt-0.5 truncate text-xs text-zinc-500">{r.variant && <span className="mr-1.5 rounded bg-sky-50 px-1.5 py-px font-medium text-sky-700">{r.variant}</span>}<span className="font-mono">{r.sku}</span>{r.brand && <> · {r.brand}</>}</div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="tabular font-semibold text-zinc-900">{tl(r.price)}</span>
                  <span className={cx("tabular text-xs font-medium", r.profit < 0 ? "text-red-700" : "text-emerald-700")}>kâr {tl(r.profit)} · %{r.margin}</span>
                  <span className="tabular ml-auto text-xs text-zinc-500">{!r.active ? "feed'de yok" : r.stock === 0 ? "tükendi" : `${num(r.stock)} stok`}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {r.listings.length ? r.listings.map((l, i) => (
                    <Badge key={i} tone={statusTone(l.status)}>{LISTING_STATUS_LABEL[l.status]}</Badge>
                  )) : <span className="text-xs text-zinc-400">Gönderilmedi</span>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden md:block">
      <Table>
        <THead>
          <tr>
            <Th className="w-10">
              <input type="checkbox" aria-label="Sayfadaki tüm ürünleri seç" className="h-4 w-4 rounded accent-brand-600" checked={all} onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))} />
            </Th>
            <Th>Ürün</Th>
            <Th className="text-right">Alış → Satış</Th>
            <Th className="text-right">Net kâr</Th>
            <Th className="text-right">Stok</Th>
            <Th>Pazaryeri ilanı</Th>
          </tr>
        </THead>
        <TBody>
          {rows.map((r) => (
            <tr key={r.id} className={cx("group relative transition-colors", selected.has(r.id) ? "bg-brand-50/50" : "hover:bg-zinc-50")}>
              <Td className="relative z-10">
                <input type="checkbox" aria-label={`${r.title} seç`} className="h-4 w-4 rounded accent-brand-600" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
              </Td>
              <Td>
                <div className="flex min-w-72 items-center gap-3">
                  <Thumb src={r.image} size={44} />
                  <div className="min-w-0">
                    <Link href={`/products/${r.id}`} className="line-clamp-1 font-medium text-zinc-900 after:absolute after:inset-0 after:content-[''] group-hover:text-brand-700">{r.title}</Link>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">
                      {r.variant && <span className="mr-1.5 rounded bg-sky-50 px-1.5 py-px font-medium text-sky-700">{r.variant}</span>}
                      {r.aiReady && <span className="mr-1.5 rounded bg-violet-50 px-1.5 py-px font-medium text-violet-700">AI</span>}
                      <span className="font-mono">{r.sku}</span>
                      {r.brand && <> · {r.brand}</>}
                      {r.category && <> · {r.category.split(" > ").slice(-2).join(" › ")}</>}
                    </div>
                  </div>
                </div>
              </Td>
              <Td className="whitespace-nowrap text-right">
                <span className="tabular text-zinc-500">{tl(r.cost)}</span>
                <ArrowRight className="mx-1.5 inline h-3 w-3 text-zinc-300" aria-label="satış" />
                <span className="tabular font-medium text-zinc-900">{tl(r.price)}</span>
              </Td>
              <Td className="whitespace-nowrap text-right">
                <div className={cx("tabular font-medium", r.profit < 0 ? "text-red-700" : "text-emerald-700")}>{tl(r.profit)}</div>
                <div className="tabular text-xs text-zinc-500">%{r.margin}</div>
              </Td>
              <Td className="text-right">
                {!r.active ? <Badge tone="red">Feed&apos;de yok</Badge> : r.stock === 0 ? <Badge tone="red">Tükendi</Badge> : <span className="tabular text-zinc-800">{num(r.stock)}</span>}
              </Td>
              <Td>
                <div className="flex flex-col items-start gap-1">
                  {r.listings.length ? (
                    r.listings.map((l, i) => (
                      <Badge key={i} tone={statusTone(l.status)} title={l.error ?? undefined}>
                        {LISTING_STATUS_LABEL[l.status]}
                        {r.listings.length > 1 && <span className="font-normal opacity-70">· {l.account}</span>}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-400">Gönderilmedi</span>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </TBody>
      </Table>
      </div>

      {/* Toplu işlem çubuğu */}
      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-3 md:bottom-6">
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-ink py-2 pl-4 pr-2 text-sm text-on-ink shadow-2xl ring-1 ring-black/10">
            <span className="font-medium"><span className="tabular">{selected.size}</span><span className="hidden sm:inline"> ürün</span> seçildi</span>
            <span className="hidden h-5 w-px bg-on-ink/20 sm:block" aria-hidden />
            <ActionForm action={sendProducts} submit={<><Send aria-hidden />Pazaryerine gönder</>} size="sm" inline>
              {[...selected].map((id) => <input key={id} type="hidden" name="product_id" value={id} />)}
              <select name="account_id" required aria-label="Pazaryeri hesabı" defaultValue={accounts.length === 1 ? accounts[0].id : ""} className="h-8 rounded-lg border-0 bg-on-ink/10 px-2 text-sm text-on-ink focus:ring-2 focus:ring-on-ink/30 [&>option]:text-zinc-900">
                {accounts.length !== 1 && <option value="">Hesap seçin…</option>}
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </ActionForm>
            <ActionForm action={bulkOptimize} submit={<><Sparkles aria-hidden /><span className="hidden sm:inline">AI içerik</span></>} variant="ghost" size="sm" inline className="[&_button]:text-on-ink [&_button:hover]:bg-on-ink/10">
              {[...selected].map((id) => <input key={id} type="hidden" name="product_id" value={id} />)}
            </ActionForm>
            <button type="button" onClick={() => setSelected(new Set())} className="rounded-lg p-1.5 text-on-ink/70 hover:bg-on-ink/10 hover:text-on-ink" aria-label="Seçimi temizle" title="Seçimi temizle">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
