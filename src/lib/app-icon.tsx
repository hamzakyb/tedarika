import { ImageResponse } from "next/og";

/** Uygulama ikonu: turuncu zemin üzerinde izometrik koli. */
export function appIcon(size: number) {
  const s = size;
  return new ImageResponse(
    (
      <div style={{ width: s, height: s, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #f97316 0%, #c2410c 100%)" }}>
        <svg width={s * 0.62} height={s * 0.62} viewBox="0 0 100 100">
          <polygon points="50,8 92,30 50,52 8,30" fill="#fde7c7" />
          <polygon points="8,30 50,52 50,96 8,74" fill="#f5c28a" />
          <polygon points="92,30 50,52 50,96 92,74" fill="#e9a35f" />
          <polygon points="29,19 71,41 71,52 29,30" fill="#fff7ed" opacity="0.8" />
        </svg>
      </div>
    ),
    { width: s, height: s },
  );
}
