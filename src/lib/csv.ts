/** Excel'de Türkçe karakterlerle doğru açılan CSV (UTF-8 BOM, noktalı virgül). */
export function toCsv(rows: (string | number | boolean | null | undefined)[][]) {
  const cell = (v: string | number | boolean | null | undefined) => {
    if (v == null) return "";
    const str = typeof v === "number" ? String(v).replace(".", ",") : typeof v === "boolean" ? (v ? "E" : "H") : String(v);
    return /[;"\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

export function csvResponse(name: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
