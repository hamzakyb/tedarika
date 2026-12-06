"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { PRICE_SERIES } from "@/lib/chart-colors";
import { cx } from "@/lib/cx";

/* ------------------------------------------------------------------ */
/* Biçimlendirme                                                       */
/* ------------------------------------------------------------------ */
export type ValueFormat = "tl" | "num";
const fmtTl = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(n);
const fmtNum = (n: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(n);
const fmt = (n: number, f: ValueFormat) => (f === "tl" ? fmtTl(n) : fmtNum(n));
const compact = (n: number) => new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const pct = (n: number) => `%${Math.round(n)}`;


/* ------------------------------------------------------------------ */
/* Sparkline — gösterge kutuları için küçük trend                      */
/* ------------------------------------------------------------------ */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const W = 96;
  const H = 32;
  const p = 4;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const x = (i: number) => p + (i / Math.max(1, values.length - 1)) * (W - p * 2);
  const y = (v: number) => p + (1 - (v - min) / (max - min || 1)) * (H - p * 2);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  const gid = useId();
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-24 overflow-visible" role="img" aria-label={label}>
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${x(last)},${H} L${x(0)},${H} Z`} fill={`url(#${gid})`} className="animate-enter" />
      <path d={d} pathLength={100} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="animate-draw" style={{ ["--len" as string]: 100, stroke: "var(--chart-axis)" }} />
      <circle cx={x(last)} cy={y(values[last] ?? 0)} r={4} fill="#f97316" strokeWidth={2} className="animate-pop" style={{ animationDelay: "900ms", stroke: "var(--color-surface)" }} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Parça-bütün çubuğu (≤ 6 parça)                                      */
/* ------------------------------------------------------------------ */
export type Part = { key: string; label: string; value: number; color: string; ink?: string };

export function SegmentedBar({ parts, format = "num", variant = "tall", showLegend = true, totalLabel }: { parts: Part[]; format?: ValueFormat; variant?: "tall" | "thin"; showLegend?: boolean; totalLabel?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const visible = parts.filter((p) => p.value > 0);
  const total = visible.reduce((a, p) => a + p.value, 0);
  const tall = variant === "tall";
  if (total <= 0) return <div className="rounded-lg bg-zinc-100 px-3 py-2 text-sm text-zinc-500">Veri yok</div>;

  return (
    <div>
      <div
        className={cx("animate-grow-x flex w-full gap-[2px] overflow-visible", tall ? "h-7" : "h-2")}
        role="img"
        aria-label={`${totalLabel ?? "Dağılım"}: ` + visible.map((p) => `${p.label} ${fmt(p.value, format)} (${pct((p.value / total) * 100)})`).join(", ")}
      >
        {visible.map((p) => {
          const share = (p.value / total) * 100;
          return (
            <div
              key={p.key}
              className={cx("relative flex items-center overflow-visible transition-opacity duration-200", tall ? "rounded-[4px]" : "rounded-full", hover && hover !== p.key && "opacity-40")}
              style={{ width: `${share}%`, background: p.color, minWidth: 4 }}
              onMouseEnter={() => setHover(p.key)}
              onMouseLeave={() => setHover(null)}
            >
              {tall && share >= 12 && (
                <span className="tabular truncate px-2 text-xs font-semibold" style={{ color: p.ink ?? "#ffffff" }}>{pct(share)}</span>
              )}
              {hover === p.key && (
                <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-zinc-200 bg-surface px-3 py-2 text-xs shadow-lg">
                  <span className="block font-medium text-zinc-900">{p.label}</span>
                  <span className="tabular block text-zinc-600">{fmt(p.value, format)} · {pct(share)}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {showLegend && (
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {visible.map((p) => (
            <li key={p.key} className={cx("flex items-center gap-2 transition-opacity", hover && hover !== p.key && "opacity-40")} onMouseEnter={() => setHover(p.key)} onMouseLeave={() => setHover(null)}>
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
              <span className="text-zinc-600">{p.label}</span>
              <span className="tabular font-medium text-zinc-900">{fmt(p.value, format)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sıralı yatay çubuklar (tek renk)                                     */
/* ------------------------------------------------------------------ */
export type RankItem = { key: string; label: string; value: number; sub?: string; href?: string };

export function RankedBars({ items, format = "num", color = "#f97316", empty = "Veri yok" }: { items: RankItem[]; format?: ValueFormat; color?: string; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <div className="py-6 text-center text-sm text-zinc-500">{empty}</div>;
  return (
    <ol className="space-y-3.5">
      {items.map((it, i) => {
        const inner = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-zinc-800 group-hover:text-zinc-950">
                <span className="tabular mr-2 text-xs text-zinc-400">{i + 1}</span>
                {it.label}
              </span>
              <span className="tabular shrink-0 font-medium text-zinc-900">{fmt(it.value, format)}</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full">
              <div
                className="animate-grow-x h-full rounded-r-[4px] transition-[filter] group-hover:brightness-90"
                style={{ width: `${Math.max(2, (it.value / max) * 100)}%`, background: color, animationDelay: `${i * 70}ms` }}
              />
            </div>
            {it.sub && <div className="mt-1 text-xs text-zinc-500">{it.sub}</div>}
          </>
        );
        return (
          <li key={it.key}>
            {it.href ? <Link href={it.href} className="group block rounded-md">{inner}</Link> : <div className="group">{inner}</div>}
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Günlük trend — metrik seçilebilir tek seri sütun grafik             */
/* ------------------------------------------------------------------ */
export type DayPoint = { key: string; label: string; revenue: number; orders: number; profit: number };
const METRICS = [
  { key: "revenue", label: "Ciro", format: "tl" as const },
  { key: "profit", label: "Kâr", format: "tl" as const },
  { key: "orders", label: "Sipariş", format: "num" as const },
];

export function TrendChart({ data }: { data: DayPoint[] }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]["key"]>("revenue");
  const [hover, setHover] = useState<number | null>(null);
  const m = METRICS.find((x) => x.key === metric)!;
  const vals = data.map((d) => d[metric as keyof DayPoint] as number);
  const total = vals.reduce((a, v) => a + v, 0);

  const W = 640;
  const H = 220;
  const pad = { l: 46, r: 8, t: 14, b: 26 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const lo = Math.min(0, ...vals);
  const hiRaw = Math.max(1, ...vals);
  const step = niceStep((hiRaw - lo) / 3);
  const top = Math.ceil(hiRaw / step) * step;
  const bottom = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let t = bottom; t <= top + 1e-9; t += step) ticks.push(Math.round(t * 100) / 100);
  const y = (v: number) => pad.t + ((top - v) / (top - bottom || 1)) * innerH;
  const band = innerW / data.length;
  const barW = Math.min(24, band - 6);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs text-zinc-500">Toplam {m.label.toLocaleLowerCase("tr")} · {data.length} gün</div>
          <div className="tabular text-2xl font-semibold tracking-tight text-zinc-900">{fmt(total, m.format)}</div>
        </div>
        <div className="flex rounded-lg bg-zinc-100 p-0.5" role="tablist" aria-label="Metrik">
          {METRICS.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={metric === x.key}
              onClick={() => setMetric(x.key)}
              className={cx("rounded-md px-3 py-1 text-sm font-medium transition", metric === x.key ? "bg-surface text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800")}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Son ${data.length} günün günlük ${m.label.toLocaleLowerCase("tr")} değeri, toplam ${fmt(total, m.format)}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} strokeWidth={1} style={{ stroke: t === 0 ? "var(--chart-axis)" : "var(--chart-grid)" }} />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tabular fill-zinc-400 text-[11px]">{t === 0 ? "0" : compact(t)}</text>
            </g>
          ))}
          <g key={metric}>
            {data.map((d, i) => {
              const v = vals[i];
              const cx0 = pad.l + band * i + band / 2;
              const x = cx0 - barW / 2;
              const yTop = y(Math.max(v, 0));
              const yBot = y(Math.min(v, 0));
              const h = Math.max(0, yBot - yTop);
              const r = Math.min(4, h);
              const active = hover === i;
              const neg = v < 0;
              const path = neg
                ? `M${x},${yTop} V${yBot - r} Q${x},${yBot} ${x + r},${yBot} H${x + barW - r} Q${x + barW},${yBot} ${x + barW},${yBot - r} V${yTop} Z`
                : `M${x},${yBot} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${yBot} Z`;
              return (
                <g key={d.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <rect x={pad.l + band * i} y={pad.t} width={band} height={innerH} style={{ fill: active ? "var(--chart-hover)" : "transparent" }} />
                  {h > 0 && (
                    <path
                      d={path}
                      className={cx("animate-grow-y transition-colors", neg ? (active ? "fill-red-600" : "fill-red-400") : active ? "fill-brand-700" : "fill-brand-500")}
                      style={{ animationDelay: `${i * 35}ms`, transformOrigin: neg ? "top" : "bottom" }}
                    />
                  )}
                  {(i % 2 === (data.length - 1) % 2 || data.length <= 7) && (
                    <text x={cx0} y={H - 8} textAnchor="middle" className={active ? "fill-zinc-800 text-[11px] font-medium" : "fill-zinc-400 text-[11px]"}>{d.label}</text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-zinc-200 bg-surface px-3 py-2 text-xs shadow-lg" style={{ left: `${((pad.l + band * hover + band / 2) / W) * 100}%` }}>
            <div className="font-medium text-zinc-900">{data[hover].label}</div>
            <div className="tabular mt-0.5 text-zinc-600">Ciro {fmtTl(data[hover].revenue)}</div>
            <div className="tabular text-zinc-600">Kâr {fmtTl(data[hover].profit)}</div>
            <div className="tabular text-zinc-500">{data[hover].orders} sipariş</div>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>Günlük değerler</caption>
        <thead><tr><th>Gün</th><th>Ciro</th><th>Kâr</th><th>Sipariş</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.key}><td>{d.label}</td><td>{fmtTl(d.revenue)}</td><td>{fmtTl(d.profit)}</td><td>{d.orders}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function niceStep(raw: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/* ------------------------------------------------------------------ */
/* Satış fiyatının kırılımı: Alış · Kargo+masraf · Komisyon · Kâr      */
/* ------------------------------------------------------------------ */

export function PriceBar({ cost, shipping, commission, profit }: { cost: number; shipping: number; commission: number; profit: number }) {
  const parts: Part[] = [
    { key: "cost", label: "Alış", value: cost, color: PRICE_SERIES.cost.css, ink: PRICE_SERIES.cost.ink },
    { key: "shipping", label: "Kargo + masraf", value: shipping, color: PRICE_SERIES.shipping.css, ink: PRICE_SERIES.shipping.ink },
    { key: "commission", label: "Komisyon", value: commission, color: PRICE_SERIES.commission.css, ink: PRICE_SERIES.commission.ink },
    { key: "profit", label: "Net kâr", value: Math.max(0, profit), color: PRICE_SERIES.profit.css, ink: PRICE_SERIES.profit.ink },
  ];
  return (
    <div>
      <SegmentedBar parts={parts} format="tl" totalLabel="Satış fiyatının kırılımı" />
      {profit < 0 && <p className="mt-2 text-xs font-medium text-red-700">Bu fiyatta zarar ediliyor: {fmtTl(profit)}</p>}
    </div>
  );
}
