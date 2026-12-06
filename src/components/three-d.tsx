"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Dönen 3D kargo kutusu (yalnızca süs, ekran okuyucudan gizli). */
export function ParcelBox({ size = 88, className }: { size?: number; className?: string }) {
  const half = size / 2;
  const face = "absolute inset-0 rounded-[6px] border border-black/10";
  return (
    <div className={cx("parcel-scene relative", className)} style={{ width: size, height: size }} aria-hidden>
      <div className="parcel-float absolute inset-0">
        <div className="parcel-cube absolute inset-0">
          <div className={cx(face, "bg-[#c8803f]")} style={{ transform: `translateZ(${half}px)` }}><Tape /><Label /></div>
          <div className={cx(face, "bg-[#b06f33]")} style={{ transform: `rotateY(180deg) translateZ(${half}px)` }}><Tape /></div>
          <div className={cx(face, "bg-[#a96a30]")} style={{ transform: `rotateY(90deg) translateZ(${half}px)` }} />
          <div className={cx(face, "bg-[#9c612b]")} style={{ transform: `rotateY(-90deg) translateZ(${half}px)` }} />
          <div className={cx(face, "bg-[#d99350]")} style={{ transform: `rotateX(90deg) translateZ(${half}px)` }}><Tape vertical /><Tape /></div>
          <div className={cx(face, "bg-[#8a5524]")} style={{ transform: `rotateX(-90deg) translateZ(${half}px)` }} />
        </div>
      </div>
      <div className="parcel-shadow absolute -bottom-6 left-1/2 h-3 w-3/4 -translate-x-1/2 rounded-[50%] bg-black/25 blur-md" />
    </div>
  );
}

function Tape({ vertical }: { vertical?: boolean }) {
  return <div className={cx("absolute bg-[#f2d8a7]/80", vertical ? "inset-y-0 left-1/2 w-[18%] -translate-x-1/2" : "inset-x-0 top-1/2 h-[18%] -translate-y-1/2")} />;
}
function Label() {
  return (
    <div className="absolute bottom-[12%] right-[10%] h-[22%] w-[34%] rounded-[2px] bg-white/90 p-[3%]">
      <div className="h-[30%] w-full bg-zinc-800/70" />
      <div className="mt-[8%] h-[15%] w-2/3 bg-zinc-400/70" />
    </div>
  );
}

/** Fareyi takip ederek hafifçe 3D eğilen kapsayıcı. */
export function Tilt({ children, className, max = 6 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reset = () => {
    if (ref.current) ref.current.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
  };
  return (
    <div
      ref={ref}
      className={cx("tilt h-full", className)}
      onMouseMove={(e) => {
        const el = ref.current;
        if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(900px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg)`;
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}
      onMouseLeave={reset}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dikdörtgen prizma (3D kutu yapı taşı)                                */
/* ------------------------------------------------------------------ */
type PrismColors = { front: string; side: string; top: string };
export function Prism({ w, h, d, colors, className, style, children }: { w: number; h: number; d: number; colors: PrismColors; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const f = "absolute left-0 top-0 rounded-[3px] border border-black/10";
  return (
    <div className={cx("absolute", className)} style={{ width: w, height: h, transformStyle: "preserve-3d", ...style }}>
      <div className={f} style={{ width: w, height: h, background: colors.front, transform: `translateZ(${d / 2}px)` }}>{children}</div>
      <div className={f} style={{ width: w, height: h, background: colors.side, transform: `rotateY(180deg) translateZ(${d / 2}px)` }} />
      <div className={f} style={{ width: d, height: h, left: (w - d) / 2, background: colors.side, transform: `rotateY(90deg) translateZ(${w / 2}px)` }} />
      <div className={f} style={{ width: d, height: h, left: (w - d) / 2, background: colors.side, transform: `rotateY(-90deg) translateZ(${w / 2}px)` }} />
      <div className={f} style={{ width: w, height: d, top: (h - d) / 2, background: colors.top, transform: `rotateX(90deg) translateZ(${h / 2}px)` }} />
      <div className={f} style={{ width: w, height: d, top: (h - d) / 2, background: colors.side, transform: `rotateX(-90deg) translateZ(${h / 2}px)` }} />
    </div>
  );
}

const BOX: PrismColors = { front: "#c8803f", side: "#a96a30", top: "#d99350" };

/** Üst üste dizilmiş, dönen 3 koli — katalog / ürünler. */
export function BoxStack({ size = 96, className }: { size?: number; className?: string }) {
  const s = size * 0.48;
  return (
    <div className={cx("parcel-scene relative", className)} style={{ width: size, height: size }} aria-hidden>
      <div className="parcel-float absolute inset-0">
        <div className="parcel-cube absolute left-1/2 top-1/2" style={{ width: 0, height: 0 }}>
          <Prism w={s} h={s} d={s} colors={BOX} style={{ transform: `translate3d(${-s * 1.02}px, ${s * 0.05}px, 0)` }}><Tape /></Prism>
          <Prism w={s} h={s} d={s} colors={{ front: "#3b82f6", side: "#2563eb", top: "#60a5fa" }} style={{ transform: `translate3d(${s * 0.02}px, ${s * 0.05}px, 0)` }}><Tape /></Prism>
          <Prism w={s} h={s} d={s} colors={{ front: "#f97316", side: "#ea580c", top: "#fb923c" }} style={{ transform: `translate3d(${-s * 0.5}px, ${-s * 0.97}px, 0)` }}><Tape /></Prism>
        </div>
      </div>
      <div className="parcel-shadow absolute -bottom-5 left-1/2 h-3 w-4/5 -translate-x-1/2 rounded-[50%] bg-black/25 blur-md" />
    </div>
  );
}

/** Dönen ₺ madeni para — fiyatlandırma. */
export function Coin({ size = 92, className }: { size?: number; className?: string }) {
  const layers = 10;
  return (
    <div className={cx("parcel-scene relative", className)} style={{ width: size, height: size }} aria-hidden>
      <div className="parcel-float absolute inset-0">
        <div className="coin-spin absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
          {Array.from({ length: layers }, (_, i) => (
            <div key={i} className="absolute inset-0 rounded-full" style={{ background: i === 0 || i === layers - 1 ? "radial-gradient(circle at 35% 30%, #fde68a, #f59e0b 55%, #b45309)" : "#b45309", transform: `translateZ(${(i - layers / 2) * 1.2}px)` }}>
              {(i === 0 || i === layers - 1) && (
                <div className="absolute inset-[12%] flex items-center justify-center rounded-full border-2 border-amber-200/70 text-[2.1em] font-bold text-amber-900/80" style={{ fontSize: size * 0.42, transform: i === 0 ? "rotateY(180deg)" : undefined }}>₺</div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="parcel-shadow absolute -bottom-5 left-1/2 h-3 w-2/3 -translate-x-1/2 rounded-[50%] bg-black/25 blur-md" />
    </div>
  );
}

/** İzometrik 3D sütunlar (yükselerek büyür) — stok / tedarikçiler. */
export function IsoBars({ size = 100, className }: { size?: number; className?: string }) {
  const bars = [0.45, 0.8, 0.6, 1];
  const w = size * 0.16;
  const colors: PrismColors[] = [
    { front: "#3b82f6", side: "#2563eb", top: "#93c5fd" },
    { front: "#f97316", side: "#ea580c", top: "#fdba74" },
    { front: "#8b5cf6", side: "#7c3aed", top: "#c4b5fd" },
    { front: "#22c55e", side: "#16a34a", top: "#86efac" },
  ];
  return (
    <div className={cx("relative", className)} style={{ width: size, height: size, perspective: 700 }} aria-hidden>
      <div className="iso-tilt absolute left-1/2 top-[70%]" style={{ transformStyle: "preserve-3d" }}>
        {bars.map((b, i) => {
          const h = size * 0.62 * b;
          return (
            <div key={i} className="iso-grow absolute" style={{ transformStyle: "preserve-3d", transform: `translate3d(${(i - 1.5) * w * 1.35 - w / 2}px, ${-h}px, 0)`, animationDelay: `${i * 120}ms` }}>
              <Prism w={w} h={h} d={w} colors={colors[i]} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ortak sahne: perspektif + yavaş salınım + yüzme + gölge            */
/* ------------------------------------------------------------------ */
function Scene({ size, className, children, spin = "sway", shadow = "w-3/4" }: { size: number; className?: string; children: ReactNode; spin?: "sway" | "spin" | "cube"; shadow?: string }) {
  return (
    <div className={cx("parcel-scene relative", className)} style={{ width: size, height: size }} aria-hidden>
      <div className="parcel-float absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
        <div className={cx("absolute left-1/2 top-1/2", spin === "sway" ? "scene-sway" : spin === "cube" ? "cube-spin" : "parcel-cube")} style={{ width: 0, height: 0, transformStyle: "preserve-3d" }}>
          {children}
        </div>
      </div>
      <div className={cx("parcel-shadow absolute -bottom-5 left-1/2 h-3 -translate-x-1/2 rounded-[50%] bg-black/30 blur-md", shadow)} />
    </div>
  );
}

/** Prizmayı (x, y, z) merkezine yerleştirir. */
const at = (x: number, y: number, z: number, w: number, h: number) => `translate3d(${x - w / 2}px, ${y - h / 2}px, ${z}px)`;

/* ------------------------------------------------------------------ */
/* 3D mağaza — pazaryerleri                                            */
/* ------------------------------------------------------------------ */
export function Storefront({ size = 100, className }: { size?: number; className?: string }) {
  const S = size;
  const body = { w: S * 0.64, h: S * 0.4, d: S * 0.42 };
  const bodyY = S * 0.1;
  const top = bodyY - body.h / 2;
  const roof = { w: S * 0.72, h: S * 0.07, d: S * 0.5 };
  const sign = { w: S * 0.42, h: S * 0.12, d: S * 0.05 };
  const awningW = S * 0.68;
  return (
    <Scene size={size} className={className} shadow="w-4/5">
      {/* gövde */}
      <Prism w={body.w} h={body.h} d={body.d} colors={{ front: "#f4f4f5", side: "#d4d4d8", top: "#e4e4e7" }} style={{ transform: at(0, bodyY, 0, body.w, body.h) }}>
        <div className="absolute bottom-0 left-[12%] h-[64%] w-[24%] rounded-t-[3px] bg-[#334155]">
          <div className="absolute right-[18%] top-1/2 h-[6%] w-[12%] rounded-full bg-amber-300" />
        </div>
        <div className="absolute right-[9%] top-[30%] h-[46%] w-[44%] overflow-hidden rounded-[2px] border-2 border-white bg-[linear-gradient(135deg,#bae6fd,#38bdf8)]">
          <div className="absolute inset-y-0 left-[30%] w-[14%] -skew-x-12 bg-white/40" />
        </div>
      </Prism>
      {/* çatı */}
      <Prism w={roof.w} h={roof.h} d={roof.d} colors={{ front: "#3f3f46", side: "#27272a", top: "#52525b" }} style={{ transform: at(0, top - roof.h / 2, 0, roof.w, roof.h) }} />
      {/* tabela */}
      <Prism w={sign.w} h={sign.h} d={sign.d} colors={{ front: "#f97316", side: "#c2410c", top: "#fb923c" }} style={{ transform: at(0, top - roof.h - sign.h / 2 - 1, 0, sign.w, sign.h) }}>
        <div className="absolute inset-x-[14%] top-[34%] h-[14%] rounded-full bg-white/90" />
        <div className="absolute inset-x-[28%] top-[60%] h-[12%] rounded-full bg-white/60" />
      </Prism>
      {/* tente */}
      <div
        className="absolute rounded-b-[6px] shadow-md"
        style={{
          width: awningW,
          height: S * 0.17,
          transformOrigin: "top center",
          transform: `translate3d(${-awningW / 2}px, ${top + 2}px, ${body.d / 2 + 1}px) rotateX(58deg)`,
          background: "repeating-linear-gradient(90deg, #ea580c 0 12.5%, #fff7ed 12.5% 25%)",
        }}
      />
    </Scene>
  );
}

/* ------------------------------------------------------------------ */
/* 2×2×2 renkli bulmaca küpü — kategori eşleştirme                     */
/* ------------------------------------------------------------------ */
export function PuzzleCube({ size = 100, className }: { size?: number; className?: string }) {
  const c = size * 0.27;
  const g = size * 0.02;
  const o = (c + g) / 2;
  const P = ["#f97316", "#3b82f6", "#facc15", "#22c55e", "#8b5cf6", "#f4f4f5"];
  let n = 0;
  const cube = (x: number, y: number, z: number) => {
    const i = n++;
    return (
      <Prism
        key={i}
        w={c}
        h={c}
        d={c}
        colors={{ front: P[i % 6], side: P[(i + 2) % 6], top: P[(i + 4) % 6] }}
        className="[&>div]:rounded-[6px] [&>div]:border-[3px] [&>div]:border-[#0f0f14]"
        style={{ transform: at(x, y, z, c, c) }}
      >
        <div className="absolute left-[14%] top-[12%] h-[22%] w-[34%] rounded-full bg-white/35 blur-[1px]" />
      </Prism>
    );
  };
  const pos = [-o, o];
  return (
    <Scene size={size} className={className} spin="cube">
      {pos.flatMap((x) => pos.map((z) => cube(x, o, z)))}
      <div className="cube-twist absolute" style={{ transformStyle: "preserve-3d" }}>
        {pos.flatMap((x) => pos.map((z) => cube(x, -o, z)))}
      </div>
    </Scene>
  );
}

/* ------------------------------------------------------------------ */
/* LED'li sunucu kabinleri — işlem kayıtları                           */
/* ------------------------------------------------------------------ */
export function ServerStack({ size = 100, className }: { size?: number; className?: string }) {
  const u = { w: size * 0.66, h: size * 0.17, d: size * 0.5 };
  const gap = size * 0.035;
  const ys = [-1, 0, 1].map((i) => i * (u.h + gap));
  return (
    <Scene size={size} className={className}>
      {ys.map((y, i) => (
        <Prism key={i} w={u.w} h={u.h} d={u.d} colors={{ front: "#27272a", side: "#18181b", top: "#3f3f46" }} style={{ transform: at(0, y, 0, u.w, u.h) }}>
          <div className="absolute inset-y-0 left-[7%] flex items-center gap-[6%]" style={{ width: "36%" }}>
            <span className="led h-[22%] w-[9%] rounded-full bg-emerald-400" style={{ animationDelay: `${i * 0.35}s` }} />
            <span className="led h-[22%] w-[9%] rounded-full bg-emerald-400" style={{ animationDelay: `${i * 0.35 + 0.6}s` }} />
            <span className={cx("h-[22%] w-[9%] rounded-full", i === 1 ? "led bg-amber-400" : "bg-zinc-600")} style={{ animationDelay: "0.2s" }} />
          </div>
          <div className="absolute right-[7%] top-1/2 flex w-[40%] -translate-y-1/2 flex-col gap-[12%]" style={{ height: "46%" }}>
            <span className="h-[30%] rounded-full bg-zinc-600" />
            <span className="h-[30%] rounded-full bg-zinc-700" />
          </div>
        </Prism>
      ))}
      {/* yükselen veri parçacıkları */}
      {[0, 1, 2].map((i) => (
        <div key={i} className="data-bit absolute h-2 w-2 rounded-[2px] bg-orange-400 shadow-[0_0_8px_2px_rgba(251,146,60,0.6)]" style={{ transform: `translate3d(${u.w / 2 + 8}px, ${ys[2]}px, ${(i - 1) * 10}px)`, animationDelay: `${i * 0.9}s` }} />
      ))}
    </Scene>
  );
}

/** Logodaki küçük dönen 3D küp. */
export function LogoCube({ size = 22 }: { size?: number }) {
  return (
    <div className="relative" style={{ width: size, height: size, perspective: 200 }} aria-hidden>
      <div className="logo-spin absolute left-1/2 top-1/2" style={{ width: 0, height: 0, transformStyle: "preserve-3d" }}>
        <Prism w={size} h={size} d={size} colors={{ front: "#f97316", side: "#c2410c", top: "#fdba74" }} className="[&>div]:rounded-[3px]" style={{ transform: at(0, 0, 0, size, size) }}>
          <div className="absolute inset-x-0 top-1/2 h-[18%] -translate-y-1/2 bg-[#fde7c7]/70" />
        </Prism>
      </div>
    </div>
  );
}
