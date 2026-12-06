"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Aktifken sayfayı belirli aralıklarla tazeler (ör. çalışan arka plan işleri). */
export function AutoRefresh({ active, ms = 3000 }: { active: boolean; ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), ms);
    return () => clearInterval(t);
  }, [active, ms, router]);
  return null;
}
