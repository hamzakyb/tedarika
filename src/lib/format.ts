export const tl = (n: number | string | null | undefined) =>
  n == null || n === ""
    ? "—"
    : new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n));

export const dateTime = (d: string | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("tr-TR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Europe/Istanbul",
      }).format(new Date(d))
    : "—";

export const num = (n: number | string | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("tr-TR").format(Number(n));

export const daysAgoIso = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();

/** Türkiye saatine (UTC+3) göre bugünün başlangıcı. */
export const istanbulTodayStartIso = () => {
  const now = new Date(Date.now() + 3 * 3600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 3 * 3600_000).toISOString();
};

/** ISO tarihini Türkiye saatine göre "YYYY-MM-DD" anahtarına çevirir. */
export const istanbulDayKey = (iso: string) => new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString().slice(0, 10);

/** Son n günün anahtar ve kısa etiketleri (eskiden yeniye). */
export const lastDays = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.now() + 3 * 3600_000 - (n - 1 - i) * 86400_000);
    const key = d.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
    return { key, label };
  });

export const relativeTime = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "az önce";
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} gün önce`;
  return dateTime(iso);
};
