"use client";

import { Check, Download, Smartphone } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "./ui";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// beforeinstallprompt olayını uygulama boyunca sakla
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Servis çalışanını kaydeder (yalnızca production). */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

export function InstallAppButton() {
  const canPrompt = useSyncExternalStore(subscribe, () => deferred !== null, () => false);
  const installed = useSyncExternalStore(
    subscribe,
    () => window.matchMedia("(display-mode: standalone)").matches,
    () => false,
  );
  const [done, setDone] = useState(false);
  const isIos = useSyncExternalStore(subscribe, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);

  if (installed || done) return <p className="inline-flex items-center gap-1.5 text-sm text-emerald-700"><Check className="h-4 w-4" aria-hidden />Uygulama yüklü</p>;
  if (canPrompt)
    return (
      <Button
        type="button"
        size="sm"
        onClick={async () => {
          await deferred?.prompt();
          const r = await deferred?.userChoice;
          if (r?.outcome === "accepted") setDone(true);
        }}
      >
        <Download aria-hidden />Uygulamayı yükle
      </Button>
    );
  return (
    <p className="flex gap-2 text-sm text-zinc-500">
      <Smartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      {isIos ? "Safari'de Paylaş › Ana Ekrana Ekle'ye dokunun." : "Tarayıcı menüsünden “Uygulamayı yükle” veya “Ana ekrana ekle”yi seçin."}
    </p>
  );
}
