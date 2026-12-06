"use client";

import { AlertTriangle, Bell, CheckCheck, MessageCircleQuestion, Package, ShoppingBag, Tag, Undo2, Users, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { markNotificationsRead } from "@/app/(dashboard)/feature-actions";
import { cx } from "@/lib/cx";

export type BellItem = { id: string; kind: string; title: string; body: string | null; href: string | null; read_at: string | null; created_at: string };

const ICON: Record<string, { icon: LucideIcon; cls: string }> = {
  order: { icon: ShoppingBag, cls: "bg-brand-50 text-brand-600" },
  stock: { icon: Package, cls: "bg-red-50 text-red-600" },
  return: { icon: Undo2, cls: "bg-red-50 text-red-600" },
  question: { icon: MessageCircleQuestion, cls: "bg-violet-50 text-violet-700" },
  job: { icon: Wrench, cls: "bg-zinc-100 text-zinc-600" },
  price: { icon: Tag, cls: "bg-emerald-50 text-emerald-700" },
  team: { icon: Users, cls: "bg-sky-50 text-sky-700" },
};

const ago = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "az önce";
  if (d < 3600) return `${Math.floor(d / 60)} dk`;
  if (d < 86400) return `${Math.floor(d / 3600)} sa`;
  return `${Math.floor(d / 86400)} gün`;
};

export function NotificationBell({ items }: { items: BellItem[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const unread = items.filter((i) => !i.read_at).length;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `Bildirimler, ${unread} okunmamış` : "Bildirimler"}
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
      >
        <Bell className={cx("h-[18px] w-[18px]", unread > 0 && "bell-ring")} aria-hidden />
        {unread > 0 && (
          <span className="animate-pop absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-surface">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-enter fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border border-zinc-200 bg-surface shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
            <div className="text-sm font-semibold text-zinc-900">Bildirimler {unread > 0 && <span className="ml-1 rounded-full bg-brand-100 px-1.5 text-xs text-brand-800">{unread}</span>}</div>
            {unread > 0 && (
              <button type="button" disabled={pending} onClick={() => start(() => markNotificationsRead())} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline disabled:opacity-50">
                <CheckCheck className="h-3.5 w-3.5" aria-hidden />Tümünü okundu yap
              </button>
            )}
          </div>
          {items.length ? (
            <ul className="max-h-[60vh] divide-y divide-zinc-100 overflow-y-auto">
              {items.map((n) => {
                const meta = ICON[n.kind] ?? { icon: AlertTriangle, cls: "bg-zinc-100 text-zinc-600" };
                const body = (
                  <>
                    <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", meta.cls)}>
                      <meta.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block text-sm", n.read_at ? "text-zinc-600" : "font-semibold text-zinc-900")}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block line-clamp-2 text-xs text-zinc-500">{n.body}</span>}
                      <span className="mt-0.5 block text-[11px] text-zinc-400">{ago(n.created_at)}</span>
                    </span>
                    {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="Okunmadı" />}
                  </>
                );
                return (
                  <li key={n.id}>
                    {n.href ? (
                      <Link
                        href={n.href}
                        onClick={() => {
                          setOpen(false);
                          if (!n.read_at) start(() => markNotificationsRead([n.id]));
                        }}
                        className="flex gap-3 px-4 py-3 transition hover:bg-zinc-50"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex gap-3 px-4 py-3">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-4 py-10 text-center text-sm text-zinc-500">Bildirim yok</div>
          )}
          <Link href="/settings" onClick={() => setOpen(false)} className="block border-t border-zinc-100 px-4 py-2.5 text-center text-xs text-zinc-500 hover:bg-zinc-50">Bildirim ve otomasyon ayarları</Link>
        </div>
      )}
    </div>
  );
}
