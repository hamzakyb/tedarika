"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

/** Önceki sayfaya döner; geçmiş yoksa (ör. bağlantıdan gelindiyse) üst sayfaya gider. */
export function BackButton({ fallback, label = "Geri" }: { fallback: string; label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        const sameOrigin = document.referrer && new URL(document.referrer).origin === window.location.origin;
        if (window.history.length > 1 && sameOrigin) router.back();
        else router.push(fallback);
      }}
      className="group inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-surface pl-2 pr-3 text-sm font-medium text-zinc-600 shadow-sm transition hover:border-zinc-300 hover:text-zinc-900"
      aria-label="Önceki sayfaya dön"
    >
      <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
      {label}
    </button>
  );
}
