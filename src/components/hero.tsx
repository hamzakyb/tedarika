import type { ReactNode } from "react";
import { BackButton } from "./back-button";
import { CountUp, type CountFormat } from "./count-up";
import { cx } from "@/lib/cx";

export type HeroStat = { label: string; value: number; format?: CountFormat; tone?: "orange" | "green" | "red" | "blue" };

const ACCENT = {
  orange: "bg-[radial-gradient(120%_140%_at_100%_0%,#7c2d12_0%,#1c1917_45%,#0c0a09_100%)]",
  blue: "bg-[radial-gradient(120%_140%_at_100%_0%,#1e3a8a_0%,#111827_45%,#0a0a0f_100%)]",
  violet: "bg-[radial-gradient(120%_140%_at_100%_0%,#4c1d95_0%,#18122b_45%,#0b0a10_100%)]",
  emerald: "bg-[radial-gradient(120%_140%_at_100%_0%,#065f46_0%,#0f1a17_45%,#090c0b_100%)]",
};
const GLOW = { orange: "bg-orange-500/25", blue: "bg-blue-500/25", violet: "bg-violet-500/25", emerald: "bg-emerald-500/25" };
const TONE = { orange: "text-[#fdba74]", green: "text-[#6ee7b7]", red: "text-[#fca5a5]", blue: "text-[#93c5fd]" };

/**
 * Liste sayfalarının üst bandı: geri butonu, başlık, açıklama, animasyonlu sayılar ve 3D görsel.
 * Her iki temada da koyu kalır; bu yüzden renkler sabit değerlerle yazılmıştır.
 */
export function PageHero({
  title,
  description,
  stats,
  visual,
  actions,
  accent = "orange",
  back = "/",
}: {
  title: string;
  description?: ReactNode;
  stats?: HeroStat[];
  visual?: ReactNode;
  actions?: ReactNode;
  accent?: keyof typeof ACCENT;
  back?: string | false;
}) {
  return (
    <section className={cx("animate-enter relative mb-8 overflow-hidden rounded-2xl px-6 py-6 text-white shadow-lg sm:px-8", ACCENT[accent])}>
      {/* süs katmanları */}
      <div className={cx("pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full blur-3xl", GLOW[accent])} aria-hidden />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "28px 28px", maskImage: "linear-gradient(to left, black, transparent 70%)" }}
        aria-hidden
      />

      <div className="relative flex items-center justify-between gap-6">
        <div className="min-w-0 flex-1">
          {back && (
            <div className="mb-4 [&_button]:border-white/15 [&_button]:bg-white/10 [&_button]:text-white [&_button]:shadow-none [&_button:hover]:bg-white/15">
              <BackButton fallback={back} />
            </div>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm text-[#d4d4d8]">{description}</p>}
          {actions && <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>}
          {stats && stats.length > 0 && (
            <dl className="stagger mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:flex sm:flex-wrap sm:gap-x-10">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="text-xs text-[#a1a1aa]">{s.label}</dt>
                  <dd className={cx("tabular mt-0.5 text-xl font-semibold tracking-tight", s.tone ? TONE[s.tone] : "text-white")}>
                    <CountUp value={s.value} format={s.format} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {visual && <div className="mr-2 hidden shrink-0 sm:block lg:mr-8">{visual}</div>}
      </div>
    </section>
  );
}

/** Koyu bant içinde kullanılacak buton stilleri. */
export const heroBtn = {
  primary: "inline-flex h-9 items-center gap-2 rounded-lg bg-orange-500 px-4 text-sm font-medium text-white shadow transition hover:bg-orange-400 [&_svg]:h-4 [&_svg]:w-4",
  ghost: "inline-flex h-9 items-center gap-2 rounded-lg bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-white/15 transition hover:bg-white/15 [&_svg]:h-4 [&_svg]:w-4",
};
