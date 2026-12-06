/**
 * Grafik renkleri — dataviz referans paletinin kategorik adımları (CSS değişkeni,
 * açık/koyu modda ayrı adımlar). validate_palette.js ile iki modda da doğrulandı:
 *  - Sipariş durumları  [turuncu, mavi, pembe, yeşil]  → light & dark PASS
 *  - Fiyat kırılımı     [mavi, turuncu, mor, yeşil]    → light & dark PASS
 * Sıra sabittir; renk varlığa bağlıdır. Her grafikte lejant + değer etiketi bulunur.
 */
export const SERIES = {
  blue: { css: "var(--series-blue)", ink: "#ffffff" },
  orange: { css: "var(--series-orange)", ink: "#ffffff" },
  magenta: { css: "var(--series-magenta)", ink: "#18181b" },
  violet: { css: "var(--series-violet)", ink: "#ffffff" },
  green: { css: "var(--series-green)", ink: "#ffffff" },
  other: { css: "var(--series-other)", ink: "#18181b" },
} as const;

export const ORDER_STATUS_SERIES = {
  pending: SERIES.orange,
  ordered: SERIES.blue,
  shipped: SERIES.magenta,
  delivered: SERIES.green,
  other: SERIES.other,
} as const;

export const PRICE_SERIES = {
  cost: SERIES.blue,
  shipping: SERIES.orange,
  commission: SERIES.violet,
  profit: SERIES.green,
} as const;
