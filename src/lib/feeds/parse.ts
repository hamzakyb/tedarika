import "server-only";
import { XMLParser } from "fast-xml-parser";
import type { FieldMapping } from "../types";

export type FeedItem = Record<string, unknown>;

export type NormalizedProduct = {
  supplier_sku: string;
  model_code: string | null;
  barcode: string | null;
  title: string;
  description: string | null;
  brand: string | null;
  category_name: string | null;
  images: string[];
  cost_price: number;
  stock: number;
  vat_rate: number;
  desi: number | null;
  attributes: { color?: string; size?: string };
  raw: FeedItem;
};

const MAX_FEED_BYTES = 200 * 1024 * 1024;

/** Tedarikçi feed'ini indirir (yalnızca http/https). */
export async function downloadFeed(url: string): Promise<string> {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Feed adresi http veya https olmalı");
  }
  const res = await fetch(parsed, {
    headers: { "User-Agent": "DropshipPanel/1.0", Accept: "*/*" },
    signal: AbortSignal.timeout(120_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Feed indirilemedi: HTTP ${res.status}`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_FEED_BYTES) throw new Error("Feed dosyası çok büyük (200MB üstü)");
  return await res.text();
}

/** "a.b.c" yolunu nesnede takip eder. */
export function getPath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc == null) return undefined;
    if (Array.isArray(acc)) acc = acc[0];
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/** Nesne ağacında en kalabalık nesne dizisini bulur (ürün listesi tahmini). */
function findLargestArray(obj: unknown, path = ""): { path: string; items: FeedItem[] } | null {
  let best: { path: string; items: FeedItem[] } | null = null;
  if (Array.isArray(obj)) {
    if (obj.length && typeof obj[0] === "object") best = { path, items: obj as FeedItem[] };
    return best;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      const found = findLargestArray(v, path ? `${path}.${k}` : k);
      if (found && (!best || found.items.length > best.items.length)) best = found;
    }
    // Tek ürünlü XML'de dizi yerine nesne gelir
    if (!best && path && Object.values(obj).every((v) => typeof v !== "object" || v === null)) {
      return null;
    }
  }
  return best;
}

function parseCsv(text: string): FeedItem[] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [";", ",", "\t", "|"]
    .map((d) => ({ d, n: firstLine.split(d).length }))
    .sort((a, b) => b.n - a.n)[0].d;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...data] = rows.filter((r) => r.some((x) => x.trim() !== ""));
  if (!header) return [];
  return data.map((r) =>
    Object.fromEntries(header.map((h, i) => [h.trim().replace(/^﻿/, ""), r[i]?.trim() ?? ""])),
  );
}

/** Feed metnini ürün nesneleri dizisine çevirir. */
export function parseFeed(
  text: string,
  format: "xml" | "json" | "csv",
  itemPath?: string | null,
): { items: FeedItem[]; detectedPath: string } {
  if (format === "csv") return { items: parseCsv(text), detectedPath: "" };

  let root: unknown;
  if (format === "json") {
    root = JSON.parse(text);
  } else {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      textNodeName: "#text",
      parseTagValue: false, // barkodların başındaki 0'lar kaybolmasın
      trimValues: true,
      processEntities: true,
      htmlEntities: true,
    });
    root = parser.parse(text);
  }

  if (itemPath) {
    const v = getPath(root, itemPath);
    const items = Array.isArray(v) ? v : v && typeof v === "object" ? [v] : [];
    return { items: items as FeedItem[], detectedPath: itemPath };
  }
  if (Array.isArray(root)) return { items: root as FeedItem[], detectedPath: "" };
  const found = findLargestArray(root);
  if (!found) throw new Error("Feed içinde ürün listesi bulunamadı; 'Ürün yolu' alanını doldurun");
  return { items: found.items, detectedPath: found.path };
}

/** Ürün nesnesindeki alanları düz "a.b" anahtarlarına açar (eşleştirme ekranı için). */
export function flattenKeys(item: unknown, prefix = "", out: Record<string, string> = {}) {
  if (item == null) return out;
  if (Array.isArray(item)) {
    flattenKeys(item[0], prefix, out);
    return out;
  }
  if (typeof item === "object") {
    const obj = item as Record<string, unknown>;
    if ("#text" in obj && Object.keys(obj).every((k) => k === "#text" || k.startsWith("@_"))) {
      out[prefix] = String(obj["#text"]).slice(0, 120);
      return out;
    }
    for (const [k, v] of Object.entries(obj)) flattenKeys(v, prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  out[prefix] = String(item).slice(0, 120);
  return out;
}

function textOf(v: unknown): string | null {
  if (v == null) return null;
  if (Array.isArray(v)) return textOf(v[0]);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("#text" in o) return textOf(o["#text"]);
    return null;
  }
  const s = String(v).trim();
  return s === "" ? null : s;
}

/** Tüm değerleri toplar (resim listeleri için). */
function allTexts(v: unknown): string[] {
  if (v == null) return [];
  if (Array.isArray(v)) return v.flatMap(allTexts);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("#text" in o) return allTexts(o["#text"]);
    return Object.values(o).flatMap(allTexts);
  }
  const s = String(v).trim();
  return s ? [s] : [];
}

/** "1.234,56" / "1,234.56" / "1234.56" biçimlerini sayıya çevirir. */
export function parseNumber(v: string | null): number {
  if (!v) return 0;
  let s = v.replace(/[^\d.,-]/g, "");
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** Yaygın Türk tedarikçi feed alan adlarından otomatik eşleştirme önerir. */
const GUESSES: Record<keyof FieldMapping, string[]> = {
  sku: ["stok_kodu", "stokkodu", "stockcode", "stock_code", "sku", "urun_kodu", "urunkodu", "productcode", "product_code", "kod", "code", "id", "urunid", "product_id"],
  model_code: ["model_kodu", "modelkodu", "model_code", "modelcode", "grup_kodu", "groupcode", "productmainid", "ana_urun_kodu"],
  barcode: ["barkod", "barcode", "gtin", "ean"],
  title: ["urun_adi", "urunadi", "urun_ismi", "baslik", "title", "name", "productname", "product_name", "adi", "isim"],
  description: ["aciklama", "description", "detay", "urun_aciklama", "details", "content"],
  brand: ["marka", "brand", "manufacturer", "uretici"],
  category: ["kategori", "category", "kategori_adi", "categoryname", "category_path", "kategori_yolu", "kategoriler"],
  price: ["bayi_fiyati", "bayifiyati", "alis_fiyati", "dealer_price", "maliyet", "fiyat", "price", "satis_fiyati", "list_price"],
  stock: ["stok", "stock", "miktar", "quantity", "adet", "stok_adedi", "stokadet"],
  vat: ["kdv", "vat", "tax", "kdv_orani", "vat_rate"],
  desi: ["desi", "weight", "agirlik"],
  images: ["resimler", "images", "image", "resim", "picture", "pictures", "gorsel", "gorseller", "resim1", "image1"],
  color: ["renk", "color", "colour", "renk_adi", "variant_color"],
  size: ["beden", "size", "numara", "olcu", "beden_adi", "variant_size"],
};

const norm = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/^@_/, "")
    .replace(/[^a-z0-9]/g, "");

export function guessMapping(keys: string[]): FieldMapping {
  const mapping: FieldMapping = {};
  for (const [field, candidates] of Object.entries(GUESSES) as [keyof FieldMapping, string[]][]) {
    if (field === "images") {
      const imgKeys = keys.filter((k) => {
        const last = norm(k.split(".").pop() ?? k);
        return candidates.some((c) => last === norm(c) || last.startsWith(norm(c).replace(/\d$/, "")));
      });
      if (imgKeys.length) mapping.images = imgKeys.slice(0, 8).join(",");
      continue;
    }
    for (const c of candidates) {
      const hit = keys.find((k) => norm(k.split(".").pop() ?? k) === norm(c));
      if (hit) {
        mapping[field] = hit;
        break;
      }
    }
  }
  return mapping;
}

export function normalizeItem(item: FeedItem, m: FieldMapping): NormalizedProduct | null {
  const get = (path?: string) => (path ? textOf(getPath(item, path)) : null);
  const sku = get(m.sku) ?? get(m.barcode);
  const title = get(m.title);
  if (!sku || !title) return null;

  const images = (m.images ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => allTexts(getPath(item, p)))
    .flatMap((s) => s.split(/[|;\s]+/))
    .filter((s) => /^https?:\/\//i.test(s));

  const vatRaw = get(m.vat);
  const vat = vatRaw ? Math.round(parseNumber(vatRaw) <= 1 ? parseNumber(vatRaw) * 100 : parseNumber(vatRaw)) : 20;

  const category = get(m.category);

  return {
    supplier_sku: sku.slice(0, 100),
    model_code: get(m.model_code),
    barcode: get(m.barcode),
    title: title.slice(0, 500),
    description: get(m.description),
    brand: get(m.brand),
    category_name: category ? category.replace(/\s*(>|\/|»)\s*/g, " > ") : null,
    images: [...new Set(images)].slice(0, 8),
    cost_price: parseNumber(get(m.price)),
    stock: Math.max(0, Math.floor(parseNumber(get(m.stock)))),
    vat_rate: [0, 1, 10, 20].includes(vat) ? vat : 20,
    desi: get(m.desi) ? parseNumber(get(m.desi)) : null,
    attributes: Object.fromEntries(
      ([["color", get(m.color)], ["size", get(m.size)]] as const).filter(([, v]) => v),
    ) as { color?: string; size?: string },
    raw: item,
  };
}
