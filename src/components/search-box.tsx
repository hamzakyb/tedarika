"use client";

import { ArrowRight, FileText, Loader2, Package, Search, ShoppingBag, Truck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { globalSearch } from "@/app/(dashboard)/actions";
import { cx } from "@/lib/cx";
import type { SearchHit } from "@/lib/search";

const GROUP: Record<SearchHit["type"], { label: string; icon: typeof Search }> = {
  page: { label: "Sayfalar", icon: FileText },
  order: { label: "Siparişler", icon: ShoppingBag },
  product: { label: "Ürünler", icon: Package },
  supplier: { label: "Tedarikçiler", icon: Truck },
};

/** Başlık çubuğundaki genel arama. ⌘K / Ctrl+K ile odaklanır, ok tuşlarıyla gezilir. */
export function SearchBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      start(async () => {
        const res = await globalSearch(q);
        setHits(res);
        setActive(0);
      });
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  const visible = q.trim().length >= 2 ? hits : [];
  const go = (href: string) => {
    setOpen(false);
    setQ("");
    setHits([]);
    input.current?.blur();
    router.push(href);
  };
  const allHref = `/search?q=${encodeURIComponent(q.trim())}`;

  return (
    <div className="relative w-full max-w-xl">
      <div className="group relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 transition group-focus-within:text-brand-600" aria-hidden />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, visible.length));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && q.trim().length >= 2) {
              e.preventDefault();
              go(active < visible.length ? visible[active].href : allHref);
            } else if (e.key === "Escape") {
              setOpen(false);
              input.current?.blur();
            }
          }}
          placeholder="Ürün, sipariş, müşteri veya sayfa ara…"
          aria-label="Panelde ara"
          role="combobox"
          aria-expanded={open && visible.length > 0}
          aria-controls="search-results"
          className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-20 text-sm text-zinc-900 shadow-inner shadow-black/[0.02] transition placeholder:text-zinc-400 focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand-500/15"
        />
        <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          {pending && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" aria-hidden />}
          {q ? (
            <button type="button" onClick={() => { setQ(""); setHits([]); input.current?.focus(); }} className="rounded p-0.5 text-zinc-400 hover:text-zinc-700" aria-label="Aramayı temizle">
              <X className="h-4 w-4" />
            </button>
          ) : (
            <kbd className="hidden rounded-md border border-zinc-200 bg-surface px-1.5 py-0.5 font-sans text-[11px] text-zinc-500 sm:inline">⌘K</kbd>
          )}
        </div>
      </div>

      {open && q.trim().length >= 2 && (
        <div id="search-results" role="listbox" className="animate-enter absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-surface shadow-2xl">
          {visible.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-500">{pending ? "Aranıyor…" : `“${q}” için sonuç yok`}</div>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto py-1">
              {visible.map((h, i) => {
                const g = GROUP[h.type];
                const first = i === 0 || visible[i - 1].type !== h.type;
                return (
                  <li key={`${h.type}-${h.id}`}>
                    {first && <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{g.label}</div>}
                    <button
                      type="button"
                      role="option"
                      aria-selected={active === i}
                      onMouseEnter={() => setActive(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => go(h.href)}
                      className={cx("flex w-full items-center gap-3 px-4 py-2 text-left transition-colors", active === i ? "bg-brand-50" : "hover:bg-zinc-50")}
                    >
                      {h.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={h.image} alt="" className="h-8 w-8 shrink-0 rounded-md border border-zinc-200 object-cover" />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-500"><g.icon className="h-4 w-4" aria-hidden /></span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className={cx("block truncate text-sm", active === i ? "font-medium text-brand-800" : "text-zinc-900")}>{h.title}</span>
                        {h.subtitle && <span className="block truncate text-xs text-zinc-500">{h.subtitle}</span>}
                      </span>
                      {active === i && <ArrowRight className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => go(allHref)}
            className={cx("flex w-full items-center justify-between border-t border-zinc-100 px-4 py-2.5 text-sm", active === visible.length ? "bg-brand-50 text-brand-800" : "text-zinc-600 hover:bg-zinc-50")}
          >
            <span>Tüm sonuçları gör: “{q}”</span>
            <span className="text-xs text-zinc-400">↵ Enter</span>
          </button>
        </div>
      )}
    </div>
  );
}
