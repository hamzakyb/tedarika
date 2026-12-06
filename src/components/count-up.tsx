"use client";

import { useEffect, useRef, useState } from "react";

export type CountFormat = "num" | "tl" | "pct";

const formatters: Record<CountFormat, (n: number) => string> = {
  num: (n) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(n),
  tl: (n) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n),
  pct: (n) => `%${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 }).format(n)}`,
};

/** Sayıyı 0'dan hedefe yumuşakça sayar. "Hareketi azalt" açıksa doğrudan gösterir. */
export function CountUp({ value, format = "num", duration = 900 }: { value: number; format?: CountFormat; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const total = reduced ? 0 : duration;
    const start = performance.now();
    const begin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = total === 0 ? 1 : Math.min(1, (now - start) / total);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(begin + (value - begin) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  const n = format === "num" ? Math.round(shown) : shown;
  return <span aria-label={formatters[format](value)}>{formatters[format](n)}</span>;
}
