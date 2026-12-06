/** Demo tedarikçi kataloğu: hem demo feed'i hem başlangıç verisi buradan üretilir. */
export type CatalogItem = {
  sku: string;
  barcode: string;
  title: string;
  brand: string;
  category: string;
  price: number;
  stock: number;
  vat: number;
  model?: string;
  color?: string;
  size?: string;
};

export const CATALOG: CatalogItem[] = [
  { sku: "TS-1001", barcode: "8680001000011", title: "Erkek Basic Pamuklu Bisiklet Yaka Tişört Siyah", brand: "Modaline", category: "Giyim > Erkek > Tişört", price: 129.9, stock: 42, vat: 10, model: "TS-1001-GRP", color: "Siyah", size: "M" },
  { sku: "TS-1002", barcode: "8680001000028", title: "Erkek Oversize Baskılı Tişört Beyaz", brand: "Modaline", category: "Giyim > Erkek > Tişört", price: 149.5, stock: 18, vat: 10 },
  { sku: "TS-1003", barcode: "8680001000035", title: "Kadın Crop Tişört Pembe", brand: "Modaline", category: "Giyim > Kadın > Tişört", price: 99.9, stock: 0, vat: 10 },
  { sku: "EL-2001", barcode: "8680001000042", title: "Kadın Çiçek Desenli Midi Elbise", brand: "Bella Rosa", category: "Giyim > Kadın > Elbise", price: 389, stock: 9, vat: 10 },
  { sku: "EL-2002", barcode: "8680001000059", title: "Kadın Saten Abiye Elbise Lacivert", brand: "Bella Rosa", category: "Giyim > Kadın > Elbise", price: 749, stock: 4, vat: 10 },
  { sku: "KZ-3001", barcode: "8680001000066", title: "Hyaluronik Asit Nemlendirici Serum 30 ml", brand: "Dermavita", category: "Kozmetik > Cilt Bakımı > Serum", price: 119, stock: 120, vat: 20 },
  { sku: "KZ-3002", barcode: "8680001000073", title: "C Vitamini Aydınlatıcı Yüz Kremi 50 ml", brand: "Dermavita", category: "Kozmetik > Cilt Bakımı > Krem", price: 159, stock: 64, vat: 20 },
  { sku: "KZ-3003", barcode: "8680001000080", title: "SPF 50 Güneş Koruyucu Krem 50 ml", brand: "Dermavita", category: "Kozmetik > Cilt Bakımı > Krem", price: 189, stock: 2, vat: 20 },
  { sku: "EV-4001", barcode: "8680001000097", title: "Bambu Kesme Tahtası 3'lü Set", brand: "Evinoks", category: "Ev & Yaşam > Mutfak > Kesme Tahtası", price: 179, stock: 35, vat: 20 },
  { sku: "EV-4002", barcode: "8680001000103", title: "Paslanmaz Çelik Termos 750 ml", brand: "Evinoks", category: "Ev & Yaşam > Mutfak > Termos", price: 229, stock: 27, vat: 20 },
  { sku: "EV-4003", barcode: "8680001000110", title: "Vakumlu Saklama Kabı 5'li Set", brand: "Evinoks", category: "Ev & Yaşam > Mutfak > Saklama Kabı", price: 259, stock: 15, vat: 20 },
  { sku: "EL-5001", barcode: "8680001000127", title: "Kablosuz Bluetooth Kulaklık TWS Beyaz", brand: "Sonix", category: "Elektronik > Kulaklık", price: 349, stock: 50, vat: 20 },
  { sku: "EL-5002", barcode: "8680001000134", title: "20W Hızlı Şarj Adaptörü USB-C", brand: "Sonix", category: "Elektronik > Şarj Cihazı", price: 119, stock: 80, vat: 20 },
  { sku: "EL-5003", barcode: "8680001000141", title: "Manyetik Araç Telefon Tutucu", brand: "Sonix", category: "Elektronik > Telefon Aksesuarı", price: 89, stock: 60, vat: 20 },
  // Aşağıdakiler başlangıçta panelde yok; "İçe aktar" ile gelir.
  { sku: "TS-1004", barcode: "8680001000158", title: "Erkek Polo Yaka Tişört Lacivert", brand: "Modaline", category: "Giyim > Erkek > Tişört", price: 179, stock: 22, vat: 10 },
  { sku: "KZ-3004", barcode: "8680001000165", title: "Retinol Gece Serumu 30 ml", brand: "Dermavita", category: "Kozmetik > Cilt Bakımı > Serum", price: 209, stock: 31, vat: 20 },
  { sku: "EV-4004", barcode: "8680001000172", title: "Silikon Spatula 4'lü Set", brand: "Evinoks", category: "Ev & Yaşam > Mutfak > Mutfak Gereçleri", price: 99, stock: 44, vat: 20 },
  { sku: "EL-5004", barcode: "8680001000189", title: "Akıllı Saat Spor Kordon Siyah", brand: "Sonix", category: "Elektronik > Akıllı Saat Aksesuarı", price: 69, stock: 100, vat: 20 },
  // Varyantlar (TS-1001 ile aynı model, farklı beden) — başlangıçta panelde var
  { sku: "TS-1001-S", barcode: "8680001000196", title: "Erkek Basic Pamuklu Bisiklet Yaka Tişört Siyah", brand: "Modaline", category: "Giyim > Erkek > Tişört", price: 129.9, stock: 12, vat: 10, model: "TS-1001-GRP", color: "Siyah", size: "S" },
  { sku: "TS-1001-L", barcode: "8680001000202", title: "Erkek Basic Pamuklu Bisiklet Yaka Tişört Siyah", brand: "Modaline", category: "Giyim > Erkek > Tişört", price: 129.9, stock: 2, vat: 10, model: "TS-1001-GRP", color: "Siyah", size: "L" },
];

/** İkinci demo tedarikçi: aynı barkodların bir kısmını daha ucuza satar. */
export const CATALOG_B: CatalogItem[] = [
  { sku: "UD-77001", barcode: "8680001000011", title: "Basic Tişört Siyah M", brand: "Modaline", category: "Tekstil > Tişört", price: 118.5, stock: 25, vat: 10 },
  { sku: "UD-77002", barcode: "8680001000066", title: "Hyaluronik Serum 30ml", brand: "Dermavita", category: "Kozmetik > Serum", price: 109, stock: 0, vat: 20 },
  { sku: "UD-77003", barcode: "8680001000127", title: "TWS Bluetooth Kulaklık Beyaz", brand: "Sonix", category: "Elektronik > Kulaklık", price: 329, stock: 14, vat: 20 },
  { sku: "UD-77004", barcode: "8680001000103", title: "Çelik Termos 750ml", brand: "Evinoks", category: "Mutfak > Termos", price: 239, stock: 40, vat: 20 },
];

export const VARIANT_INDEXES = [18, 19];

export const INITIAL_COUNT = 14;

export const imageFor = (sku: string, n = 1) => `https://picsum.photos/seed/${sku}-${n}/600/600`;

/** Demo feed XML'i (fiyat/stok her saat biraz oynar ki senkron değişiklik bulsun). */
export function catalogXml(list: CatalogItem[] = CATALOG) {
  const hour = Math.floor(Date.now() / 3600_000);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const rows = list.map((c, i) => {
    const wobble = ((hour + i) % 3) - 1; // -1, 0, +1
    const stock = Math.max(0, c.stock + wobble * 2);
    const price = (c.price * (1 + wobble * 0.02)).toFixed(2).replace(".", ",");
    return `  <Urun>
    <stok_kodu>${c.sku}</stok_kodu>
    <barkod>${c.barcode}</barkod>
    <urun_adi><![CDATA[${c.title}]]></urun_adi>
    <marka>${esc(c.brand)}</marka>
    <kategori>${esc(c.category)}</kategori>
    <bayi_fiyati>${price}</bayi_fiyati>
    <stok>${stock}</stok>
    <kdv>${c.vat}</kdv>${c.model ? `\n    <model_kodu>${c.model}</model_kodu>` : ""}${c.color ? `\n    <renk>${c.color}</renk>` : ""}${c.size ? `\n    <beden>${c.size}</beden>` : ""}
    <aciklama><![CDATA[<p>${c.title}. Demo ürün açıklaması.</p>]]></aciklama>
    <resimler><resim>${imageFor(c.sku, 1)}</resim><resim>${imageFor(c.sku, 2)}</resim></resimler>
  </Urun>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Urunler>\n${rows.join("\n")}\n</Urunler>\n`;
}
