"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Toaster } from "sonner";
import { cx } from "@/lib/cx";

export type ThemePref = "light" | "dark" | "system";

/** <head> içinde, boyamadan önce çalışır: tercih edilen temayı uygular (flaş olmaz). */
export const THEME_SCRIPT = `(function(){try{var sb=localStorage.getItem('sidebar');if(sb)document.documentElement.dataset.sidebar=sb;var t=localStorage.getItem('theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.dataset.themePref=t;}catch(e){}})();`;

const EVENT = "themechange";

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.themePref = pref;
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if ((document.documentElement.dataset.themePref ?? "system") === "system") apply("system");
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  mq.addEventListener("change", onSystem);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
    mq.removeEventListener("change", onSystem);
  };
}

const getPref = () => (document.documentElement.dataset.themePref as ThemePref) ?? "system";
const getResolved = () => (document.documentElement.dataset.theme as "light" | "dark") ?? "light";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Açık", icon: Sun },
  { value: "dark", label: "Koyu", icon: Moon },
  { value: "system", label: "Sistem", icon: Monitor },
];

export function ThemeToggle({ compact }: { compact?: boolean }) {
  const pref = useSyncExternalStore(subscribe, getPref, () => "system" as ThemePref);
  return (
    <div className="flex rounded-lg bg-zinc-100 p-0.5 collapsed:flex-col" role="radiogroup" aria-label="Görünüm teması">
      {OPTIONS.map((o) => {
        const active = pref === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${o.label} tema`}
            onClick={() => {
              localStorage.setItem("theme", o.value);
              apply(o.value);
            }}
            className={cx(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition",
              active ? "bg-surface text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800",
            )}
          >
            <o.icon className="h-3.5 w-3.5" aria-hidden />
            {!compact && <span className="collapsed:hidden">{o.label}</span>}
            {compact && <span className="sr-only">{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Seçili temaya uyan bildirim alanı. */
export function ThemedToaster() {
  const theme = useSyncExternalStore(subscribe, getResolved, () => "light" as const);
  return <Toaster position="bottom-right" richColors closeButton theme={theme} mobileOffset={{ bottom: 96 }} />;
}
