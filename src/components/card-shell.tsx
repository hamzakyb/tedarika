"use client";

import { useRef, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Kart kabuğu: imleç konumunu CSS değişkenlerine yazar (ışık ve kenar parlaması için). */
export function CardShell({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  return (
    <section
      ref={ref}
      className={cx("card-spot", className)}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}
    >
      {children}
    </section>
  );
}
