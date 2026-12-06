"use client";

import {
  BarChart3,
  Calculator,
  MessageCircleQuestion,
  Settings,
  Undo2,
  Users,
  GitMerge,
  LayoutDashboard,
  Menu,
  ScrollText,
  ShoppingBag,
  Store,
  Truck,
  Package,
  PanelLeftClose,
  Plus,
  Send,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/cx";
import { ThemeToggle } from "./theme";
import { LogoCube } from "./three-d";

export type NavCounts = { orders?: number; problems?: number; unmapped?: number; returns?: number; questions?: number };

type Item = { href: string; label: string; icon: LucideIcon; count?: keyof NavCounts; tone?: "orange" | "red" };
const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ href: "/", label: "Genel Bakış", icon: LayoutDashboard }] },
  {
    title: "Satış",
    items: [
      { href: "/orders", label: "Siparişler", icon: ShoppingBag, count: "orders", tone: "orange" },
      { href: "/returns", label: "İadeler", icon: Undo2, count: "returns", tone: "red" },
      { href: "/questions", label: "Müşteri Soruları", icon: MessageCircleQuestion, count: "questions", tone: "orange" },
    ],
  },
  {
    title: "Katalog",
    items: [
      { href: "/products", label: "Ürünler", icon: Package, count: "problems", tone: "red" },
      { href: "/suppliers", label: "Tedarikçiler", icon: Truck },
      { href: "/categories", label: "Kategori Eşleştirme", icon: GitMerge, count: "unmapped", tone: "orange" },
    ],
  },
  { title: "Analiz", items: [{ href: "/reports", label: "Raporlar", icon: BarChart3 }] },
  {
    title: "Ayarlar",
    items: [
      { href: "/pricing", label: "Fiyat Kuralları", icon: Calculator },
      { href: "/marketplaces", label: "Pazaryerleri", icon: Store },
      { href: "/team", label: "Ekip", icon: Users },
      { href: "/settings", label: "Ayarlar", icon: Settings },
    ],
  },
  { title: "Sistem", items: [{ href: "/logs", label: "İşlem Kayıtları", icon: ScrollText }] },
];

const COUNT_HINT: Record<keyof NavCounts, string> = {
  returns: "işlem bekleyen iade",
  questions: "cevap bekleyen soru",
  orders: "tedarikçiye verilecek sipariş",
  problems: "sorunlu ilan",
  unmapped: "eşleştirilmemiş kategori",
};

function NavList({ pathname, counts }: { pathname: string; counts?: NavCounts }) {
  const navRef = useRef<HTMLElement>(null);
  const indRef = useRef<HTMLDivElement>(null);

  // Aktif öğenin arkasındaki vurguyu ölç ve kaydırarak taşı
  useLayoutEffect(() => {
    const nav = navRef.current;
    const ind = indRef.current;
    if (!nav || !ind) return;
    const place = () => {
      const a = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!a) {
        ind.style.opacity = "0";
        return;
      }
      // Ekran koordinatlarıyla ölç (giriş animasyonundaki transform offsetParent'ı değiştirir)
      const n = nav.getBoundingClientRect();
      const r = a.getBoundingClientRect();
      const li = a.parentElement;
      const shiftX = li ? new DOMMatrixReadOnly(getComputedStyle(li).transform === "none" ? undefined : getComputedStyle(li).transform).m41 : 0;
      ind.style.opacity = "1";
      ind.style.transform = `translate(${r.left - n.left - shiftX}px, ${r.top - n.top}px)`;
      ind.style.width = `${r.width}px`;
      ind.style.height = `${r.height}px`;
      requestAnimationFrame(() => (ind.dataset.ready = "1"));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    nav.addEventListener("animationend", place);
    return () => {
      ro.disconnect();
      nav.removeEventListener("animationend", place);
    };
  }, [pathname]);

  let index = 0;
  return (
    <nav ref={navRef} className="relative space-y-5" aria-label="Ana menü">
      {/* kayan aktif vurgu */}
      <div
        ref={indRef}
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 rounded-xl bg-gradient-to-r from-brand-600 to-orange-500 opacity-0 shadow-[0_6px_18px_-6px_rgba(234,88,12,0.65)] data-[ready]:transition-[transform,width,height,opacity] data-[ready]:duration-500 data-[ready]:ease-[cubic-bezier(0.22,1,0.36,1)]"
      >
        <span className="absolute inset-0 overflow-hidden rounded-xl">
          <span className="nav-sheen absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        </span>
      </div>

      {GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.title && (
            <div className="mb-1.5 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 collapsed:mx-auto collapsed:mb-2 collapsed:h-px collapsed:w-8 collapsed:overflow-hidden collapsed:bg-zinc-200 collapsed:px-0 collapsed:text-transparent">
              {g.title}
              <span className="h-px flex-1 bg-gradient-to-r from-zinc-200 to-transparent" aria-hidden />
            </div>
          )}
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const active = i.href === "/" ? pathname === "/" : pathname.startsWith(i.href);
              const n = i.count ? counts?.[i.count] ?? 0 : 0;
              const Icon = i.icon;
              const delay = index++ * 45;
              return (
                <li key={i.href} className="nav-item" style={{ animationDelay: `${delay}ms` }}>
                  <Link
                    href={i.href}
                    title={i.label}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "group relative z-10 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-[color,background-color,transform] duration-200",
                      active ? "text-white" : "text-zinc-600 hover:translate-x-0.5 hover:bg-zinc-100 hover:text-zinc-900 collapsed:hover:translate-x-0",
                    )}
                  >
                    <span
                      className={cx(
                        "relative flex h-5 w-5 shrink-0 items-center justify-center transition-transform duration-300 group-hover:scale-110",
                        !active && "group-hover:-rotate-6",
                      )}
                    >
                      <Icon className={cx("h-[18px] w-[18px]", active ? "text-white" : "text-zinc-400 transition-colors group-hover:text-brand-600")} aria-hidden />
                    </span>
                    <span className="flex-1 truncate transition-opacity duration-200 collapsed:opacity-0">{i.label}</span>
                    {n > 0 && (
                      <span
                        title={`${n} ${COUNT_HINT[i.count!]}`}
                        className={cx(
                          "animate-pop tabular relative min-w-5 rounded-full px-1.5 py-px text-center text-xs font-semibold collapsed:absolute collapsed:right-1 collapsed:top-0.5 collapsed:min-w-4 collapsed:px-1 collapsed:text-[10px]",
                          active ? "bg-white/25 text-white" : i.tone === "red" ? "bg-red-100 text-red-700" : "bg-brand-100 text-brand-800",
                        )}
                        style={{ animationDelay: `${delay + 250}ms` }}
                      >
                        {i.count === "orders" && !active && <span className="absolute inset-0 animate-ping rounded-full bg-brand-400/40" aria-hidden />}
                        <span className="relative">{n}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Nav({ counts }: { counts?: NavCounts }) {
  return <NavList pathname={usePathname()} counts={counts} />;
}

/** Prerender sırasında (yol bilinmeden) gösterilen sürüm. */
export function NavFallback() {
  return <NavList pathname="" />;
}

const OPEN_MENU = "open-mobile-menu";

/** Mobil çekmece menü. Alt sekme çubuğundaki "Menü" de bunu açar. */
export function MobileNav({ children, hideTrigger }: { children: ReactNode; hideTrigger?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_MENU, onOpen);
    return () => window.removeEventListener(OPEN_MENU, onOpen);
  }, []);
  return (
    <>
      {!hideTrigger && (
        <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100" aria-label="Menüyü aç">
          <Menu className="h-5 w-5" />
        </button>
      )}
      {open && createPortal(
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Menü">
          <div className="sheet-backdrop absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="drawer-in absolute inset-y-0 left-0 flex w-[82%] max-w-80 flex-col bg-surface shadow-2xl">
            <div className="flex items-center justify-between px-4 py-4">
              <Brand />
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Menüyü kapat">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className="flex-1 overflow-y-auto px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) setOpen(false);
              }}
            >
              {children}
              <div className="mt-6 border-t border-zinc-100 pt-4"><ThemeToggle /></div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Mobil alt sekme çubuğu + hızlı işlemler                             */
/* ------------------------------------------------------------------ */
const MORE = ["/suppliers", "/categories", "/pricing", "/marketplaces", "/logs", "/search", "/returns", "/questions", "/reports", "/team", "/settings"];

export function MobileTabBar({ counts }: { counts?: NavCounts }) {
  return <TabBar pathname={usePathname()} counts={counts} />;
}

/** Prerender sırasında (yol bilinmeden) gösterilen sürüm. */
export function MobileTabBarFallback() {
  return <TabBar pathname="" />;
}

function TabBar({ pathname, counts }: { pathname: string; counts?: NavCounts }) {
  const [sheet, setSheet] = useState(false);
  const tabs: { key: string; href?: string; label: string; icon: LucideIcon; badge?: number; tone?: "orange" | "red"; active: boolean }[] = [
    { key: "home", href: "/", label: "Ana Sayfa", icon: LayoutDashboard, active: pathname === "/" },
    { key: "orders", href: "/orders", label: "Siparişler", icon: ShoppingBag, badge: counts?.orders, tone: "orange", active: pathname.startsWith("/orders") },
    { key: "fab", label: "Hızlı işlem", icon: Plus, active: false },
    { key: "products", href: "/products", label: "Ürünler", icon: Package, badge: counts?.problems, tone: "red", active: pathname.startsWith("/products") },
    { key: "menu", label: "Menü", icon: Menu, active: MORE.some((m) => pathname.startsWith(m)) },
  ];
  const activeIndex = tabs.findIndex((t) => t.active);

  return (
    <>
      <nav aria-label="Alt menü" className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-surface/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.15)] backdrop-blur-xl md:hidden">
        <div className="relative grid grid-cols-5">
          {/* kayan aktif çizgi */}
          <span
            aria-hidden
            className="absolute top-0 h-[3px] w-[20%] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`, opacity: activeIndex >= 0 ? 1 : 0 }}
          >
            <span className="mx-auto block h-full w-10 rounded-b-full bg-gradient-to-r from-brand-600 to-orange-400" />
          </span>
          {tabs.map((t) => {
            if (t.key === "fab") {
              return (
                <div key={t.key} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setSheet(true)}
                    aria-label="Hızlı işlemler"
                    aria-expanded={sheet}
                    className="-mt-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-orange-600 text-white shadow-[0_10px_24px_-6px_rgba(234,88,12,0.7)] ring-4 ring-surface transition active:scale-95"
                  >
                    <Plus className={cx("h-6 w-6 transition-transform duration-300", sheet && "rotate-45")} aria-hidden />
                  </button>
                </div>
              );
            }
            const inner = (
              <>
                <span className={cx("relative flex h-7 w-12 items-center justify-center rounded-full transition-all duration-300", t.active ? "bg-brand-50 text-brand-600" : "text-zinc-500")}>
                  <t.icon className={cx("h-[20px] w-[20px] transition-transform duration-300", t.active && "scale-110")} aria-hidden />
                  {!!t.badge && (
                    <span className={cx("animate-pop absolute -right-0.5 -top-1 min-w-[18px] rounded-full px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-surface", t.tone === "red" ? "bg-red-500" : "bg-brand-600")}>
                      {t.badge}
                    </span>
                  )}
                </span>
                <span className={cx("text-[11px] transition-colors", t.active ? "font-semibold text-zinc-900" : "text-zinc-500")}>{t.label}</span>
              </>
            );
            const cls = "flex flex-col items-center gap-0.5 pb-2 pt-2.5 active:scale-95 transition-transform";
            return t.href ? (
              <Link key={t.key} href={t.href} aria-current={t.active ? "page" : undefined} className={cls}>{inner}</Link>
            ) : (
              <button key={t.key} type="button" onClick={() => window.dispatchEvent(new Event(OPEN_MENU))} className={cls} aria-label="Tüm menüyü aç">{inner}</button>
            );
          })}
        </div>
      </nav>
      {sheet && <QuickActions onClose={() => setSheet(false)} />}
    </>
  );
}

const ACTIONS: { href: string; label: string; sub: string; icon: LucideIcon; tint: string }[] = [
  { href: "/orders?supplier_status=pending", label: "Bekleyen siparişler", sub: "Tedarikçiye ilet", icon: ShoppingBag, tint: "from-orange-500 to-amber-400" },
  { href: "/products?listing=none", label: "Ürün gönder", sub: "Pazaryerine aç", icon: Send, tint: "from-blue-500 to-sky-400" },
  { href: "/categories", label: "Kategori eşle", sub: "Trendyol'a bağla", icon: GitMerge, tint: "from-violet-500 to-fuchsia-400" },
  { href: "/suppliers/new", label: "Tedarikçi ekle", sub: "XML feed", icon: Truck, tint: "from-emerald-500 to-teal-400" },
  { href: "/pricing?new=1", label: "Fiyat kuralı", sub: "Komisyon, kâr", icon: Calculator, tint: "from-amber-500 to-yellow-400" },
  { href: "/questions", label: "Soruları cevapla", sub: "AI öneriyle", icon: MessageCircleQuestion, tint: "from-pink-500 to-rose-400" },
  { href: "/returns", label: "İadeler", sub: "Tedarikçiye ilet", icon: Undo2, tint: "from-red-500 to-orange-400" },
  { href: "/reports", label: "Kâr raporu", sub: "Excel'e aktar", icon: BarChart3, tint: "from-sky-500 to-cyan-400" },
];

function QuickActions({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Hızlı işlemler">
      <div className="sheet-backdrop absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="sheet-up absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-300" aria-hidden />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">Hızlı işlemler</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100" aria-label="Kapat"><X className="h-5 w-5" /></button>
        </div>
        <ul className="stagger grid grid-cols-3 gap-3">
          {ACTIONS.map((a) => (
            <li key={a.href}>
              <Link href={a.href} onClick={onClose} className="flex flex-col items-center gap-2 rounded-2xl border border-zinc-200/80 p-3 text-center transition active:scale-95">
                <span className={cx("flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md", a.tint)}>
                  <a.icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="text-xs font-semibold leading-tight text-zinc-900">{a.label}</span>
                <span className="-mt-1 text-[10px] text-zinc-500">{a.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

export function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-2.5" title="Dropship Panel">
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-700 shadow-md ring-1 ring-black/10">
        <LogoCube size={22} />
      </span>
      <span className="overflow-hidden whitespace-nowrap leading-tight transition-opacity duration-200 collapsed:w-0 collapsed:opacity-0">
        <span className="block text-sm font-semibold text-zinc-900">Dropship Panel</span>
        <span className="block text-[11px] text-zinc-500">Pazaryeri yönetimi</span>
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Daraltılabilir kenar menü                                           */
/* ------------------------------------------------------------------ */
const sidebarSubscribe = (cb: () => void) => {
  window.addEventListener("sidebarchange", cb);
  return () => window.removeEventListener("sidebarchange", cb);
};
const isCollapsed = () => document.documentElement.dataset.sidebar === "collapsed";

export function SidebarToggle() {
  const collapsed = useSyncExternalStore(sidebarSubscribe, isCollapsed, () => false);
  return (
    <button
      type="button"
      onClick={() => {
        const next = collapsed ? "expanded" : "collapsed";
        document.documentElement.dataset.sidebar = next;
        localStorage.setItem("sidebar", next);
        window.dispatchEvent(new Event("sidebarchange"));
      }}
      aria-label={collapsed ? "Menüyü genişlet" : "Menüyü daralt"}
      aria-expanded={!collapsed}
      title={collapsed ? "Menüyü genişlet" : "Menüyü daralt"}
      className="absolute -right-3 top-8 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-surface text-zinc-500 shadow-md transition hover:scale-110 hover:text-brand-600"
    >
      <PanelLeftClose className="h-3.5 w-3.5 transition-transform duration-300 collapsed:rotate-180" aria-hidden />
    </button>
  );
}
