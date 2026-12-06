import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { isDemo } from "./demo/store";

/**
 * Claude ile metin üretimi. ANTHROPIC_API_KEY yoksa (veya demo modunda) kurallı
 * bir şablon kullanılır; arayüz hangisinin kullanıldığını gösterir.
 */
const MODEL = "claude-opus-5-5";

export function aiAvailable() {
  return !isDemo() && Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

async function ask(system: string, prompt: string, maxTokens = 2000): Promise<string> {
  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system,
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason === "refusal") throw new Error("Yapay zekâ bu isteği yanıtlamadı");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  if (!text) throw new Error("Yapay zekâ boş yanıt döndü");
  return text;
}

const strip = (html: string | null | undefined) => (html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------ */
/* Ürün içeriği: başlık + açıklama                                     */
/* ------------------------------------------------------------------ */
export type ProductInput = { title: string; description?: string | null; brand?: string | null; category?: string | null; color?: string; size?: string };

export async function generateProductContent(p: ProductInput): Promise<{ title: string; description: string; source: "ai" | "template" }> {
  if (!aiAvailable()) return { ...templateContent(p), source: "template" };
  const system =
    "Sen Türkiye pazaryerleri (Trendyol) için ürün içeriği yazan bir e-ticaret editörüsün. " +
    "Abartısız, doğru ve aranabilir Türkçe yazarsın; ürün bilgisinde olmayan özellik (malzeme, ölçü, garanti vb.) uydurmazsın.";
  const prompt = `Aşağıdaki ürün için yeni bir başlık ve açıklama yaz.

Kurallar:
- Başlık en fazla 100 karakter: Marka + ürün tipi + ayırt edici özellikler (renk/beden varsa ekle). Büyük harf yığını, emoji ve "en ucuz" gibi iddialar kullanma.
- Açıklama: 2-3 kısa paragraf ve ardından 4-6 maddelik "Özellikler" listesi, basit HTML (<p>, <ul>, <li>, <strong>) ile.
- Yalnızca verilen bilgileri kullan; bilinmeyen bilgiyi yazma.
- Yanıtı yalnızca şu JSON biçiminde ver: {"title": "...", "description": "..."}

Ürün bilgisi:
- Mevcut başlık: ${p.title}
- Marka: ${p.brand ?? "-"}
- Kategori: ${p.category ?? "-"}
- Renk: ${p.color ?? "-"} · Beden: ${p.size ?? "-"}
- Tedarikçi açıklaması: ${strip(p.description).slice(0, 3000) || "-"}`;
  const text = await ask(system, prompt, 3000);
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) throw new Error("Yapay zekâ yanıtı okunamadı");
  const parsed = JSON.parse(json) as { title?: string; description?: string };
  if (!parsed.title || !parsed.description) throw new Error("Yapay zekâ yanıtı eksik");
  return { title: parsed.title.slice(0, 100), description: parsed.description.slice(0, 30000), source: "ai" };
}

function templateContent(p: ProductInput) {
  const words = p.title.split(/\s+/).filter(Boolean);
  const brand = p.brand && !p.title.toLocaleLowerCase("tr").startsWith(p.brand.toLocaleLowerCase("tr")) ? `${p.brand} ` : "";
  const extras = [p.color, p.size].filter((x) => x && !p.title.includes(x!)).join(" ");
  const title = `${brand}${words.join(" ")}${extras ? ` ${extras}` : ""}`.slice(0, 100);
  const base = strip(p.description) || p.title;
  const cat = p.category?.split(" > ").at(-1);
  const description =
    `<p><strong>${title}</strong>${cat ? `, ${cat.toLocaleLowerCase("tr")} kategorisinde` : ""} günlük kullanım için tasarlandı.</p>` +
    `<p>${base}</p>` +
    `<ul>${[p.brand && `Marka: ${p.brand}`, p.color && `Renk: ${p.color}`, p.size && `Beden: ${p.size}`, cat && `Kategori: ${cat}`, "Orijinal ve faturalı ürün"]
      .filter(Boolean)
      .map((x) => `<li>${x}</li>`)
      .join("")}</ul>`;
  return { title, description };
}

/* ------------------------------------------------------------------ */
/* Müşteri sorusuna cevap önerisi                                      */
/* ------------------------------------------------------------------ */
export async function suggestAnswer(q: { question: string; productName?: string | null; productInfo?: string | null }): Promise<{ text: string; source: "ai" | "template" }> {
  if (!aiAvailable()) return { text: templateAnswer(q.question), source: "template" };
  const system =
    "Trendyol satıcısı adına müşteri sorularını yanıtlıyorsun. Kibar, kısa (2-4 cümle) ve doğru yaz. " +
    "Ürün bilgisinde olmayan bir şeyi kesinmiş gibi söyleme; emin değilsen bunu belirt ve ürün sayfasını incelemesini öner. " +
    "Telefon, e-posta, dış bağlantı veya pazaryeri dışı satış yönlendirmesi yazma (pazaryeri kuralı).";
  const prompt = `Ürün: ${q.productName ?? "-"}
Ürün bilgisi: ${strip(q.productInfo).slice(0, 2000) || "-"}

Müşteri sorusu: ${q.question}

Yalnızca müşteriye gönderilecek cevap metnini yaz (en az 10, en fazla 600 karakter).`;
  const text = await ask(system, prompt, 800);
  return { text: text.slice(0, 2000), source: "ai" };
}

function templateAnswer(question: string) {
  const q = question.toLocaleLowerCase("tr");
  if (/(kargo|ne zaman|teslim)/.test(q)) return "Merhaba, siparişleriniz genellikle 1-2 iş günü içinde kargoya verilmektedir. Kargo takip bilgisine sipariş detayından ulaşabilirsiniz. İyi alışverişler dileriz.";
  if (/(beden|kalıp|numara)/.test(q)) return "Merhaba, ürünümüz standart kalıptır; normalde giydiğiniz bedeni tercih etmenizi öneririz. Ölçü tablosunu ürün görsellerinde inceleyebilirsiniz. İyi alışverişler dileriz.";
  if (/(uyumlu|uyar|destekli)/.test(q)) return "Merhaba, uyumluluk bilgisi ürün açıklamasında yer almaktadır. Cihaz modelinizi açıklamadaki listeyle karşılaştırmanızı rica ederiz. İyi alışverişler dileriz.";
  if (/(fatura|orijinal|garanti)/.test(q)) return "Merhaba, tüm ürünlerimiz orijinal olup faturalı olarak gönderilmektedir. İyi alışverişler dileriz.";
  return "Merhaba, sorunuz için teşekkür ederiz. Ürünle ilgili detaylı bilgiyi ürün açıklamasında bulabilirsiniz; başka bir sorunuz olursa memnuniyetle yardımcı oluruz. İyi alışverişler dileriz.";
}
