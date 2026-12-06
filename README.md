<p align="center"><img src="docs/logo.png" width="96" alt="Tedarika logosu"></p>

<h1 align="center">Tedarika</h1>

<p align="center"><b>Pazaryeri dropshipping merkezi</b> — Trendyol, Hepsiburada ve n11 için tek panel.</p>

**Tedarika**, dropshipping satıcıları için bir yönetim panelidir. Tedarikçi feed'inden ürünleri çeker, fiyatı kârınıza göre hesaplar, pazaryerine ilan açar, fiyat/stoğu otomatik günceller ve gelen siparişleri tedarikçiye iletmenizi kolaylaştırır.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js) ![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white) ![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ecf8e?logo=supabase&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-38bdf8?logo=tailwindcss&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)

![Genel Bakış](docs/screenshots/dashboard.png)

## Öne çıkanlar

- **Tek ekranda bekleyen işler** — tedarikçiye verilecek siparişler, cevapsız sorular, iadeler, kritik stok, hatalı ilanlar ve eşleşmemiş kategoriler “Yapılacaklar” listesinde.
- **Feed'den pazaryerine otomatik akış** — XML / JSON / CSV feed → fiyat kuralı → kategori eşleştirme → Trendyol'da ilan → fiyat & stok senkronu → sipariş.
- **Kâr odaklı fiyatlama** — komisyon, kargo ve ek masrafları içeren formül, minimum kâr koruması, buybox'a göre rekabetçi fiyat önerisi.
- **Sipariş takibi** — Sipariş geldi → Tedarikçiye verildi → Kargoda → Teslim edildi adımları; adres ve sipariş metnini tek tıkla kopyalama, kâr kırılımı.
- **Yapay zekâ** — Claude ile ürün başlığı/açıklaması iyileştirme ve müşteri sorularına cevap önerisi.
- **Raporlar** — ciro, kâr, kategori/tedarikçi/ürün bazında analiz, hakediş mutabakatı, Excel'e aktarma.
- **Ekip, bildirimler, PWA** — rol bazlı ekip erişimi, uygulama içi bildirimler, telefona uygulama olarak yükleme.
- **Açık / koyu tema, mobil uyumlu** — alt gezinme çubuğu, kart görünümlü listeler, animasyonlu grafikler ve 3B görseller.
- **Demo modu** — Supabase bağlamadan örnek verilerle tüm paneli deneyin.

## Ekran görüntüleri

| Siparişler | Sipariş detayı |
|---|---|
| ![Siparişler](docs/screenshots/orders.png) | ![Sipariş detayı](docs/screenshots/order-detail.png) |
| **Ürünler** | **Ürün detayı** |
| ![Ürünler](docs/screenshots/products.png) | ![Ürün detayı](docs/screenshots/product-detail.png) |
| **Fiyat kuralları** | **Kategori eşleştirme** |
| ![Fiyat kuralları](docs/screenshots/pricing.png) | ![Kategori eşleştirme](docs/screenshots/categories.png) |
| **Raporlar** | **Müşteri soruları** |
| ![Raporlar](docs/screenshots/reports.png) | ![Müşteri soruları](docs/screenshots/questions.png) |
| **Pazaryerleri** | **Koyu tema** |
| ![Pazaryerleri](docs/screenshots/marketplaces.png) | ![Koyu tema](docs/screenshots/reports-dark.png) |

<p align="center">
  <img src="docs/screenshots/mobile-dashboard.png" width="260" alt="Mobil – Genel Bakış">
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-orders.png" width="260" alt="Mobil – Siparişler (koyu tema)">
  &nbsp;&nbsp;
  <img src="docs/screenshots/dashboard-dark.png" width="420" alt="Koyu tema – Genel Bakış">
</p>

## Hızlı deneme (demo modu)

Supabase veya pazaryeri hesabı olmadan arayüzü incelemek için:

```bash
npm install
echo "DEMO_MODE=1" > .env.local
npm run dev
```

http://localhost:3000 adresini açın. Giriş atlanır; ürünler, siparişler, iadeler ve sorular örnek veridir, pazaryerine hiçbir şey gönderilmez. Üstteki **Verileri sıfırla** ile başlangıç durumuna dönebilirsiniz.

## Teknoloji

- **Next.js 16** (App Router, Server Components, Server Actions, `proxy.ts`, Cache Components)
- **Supabase** — Postgres, Auth, Row Level Security (ekip rolleriyle)
- **Tailwind CSS 4**, lucide-react ikonları, sonner bildirimleri, CSS 3B animasyonlar
- **Claude API** (`@anthropic-ai/sdk`) — ürün içeriği ve soru cevabı önerisi
- **Vercel Cron** — 30 dakikada bir tam senkron, 5 dakikada bir iş kuyruğu

## Özellikler

| Akış | Açıklama |
|---|---|
| **Tedarikçi feed'i** | Tedarikçinin XML / JSON / CSV bayi feed'ini indirir, alanları (stok kodu, barkod, ad, fiyat, stok, marka, kategori, görseller…) eşleştirir, ürünleri içe aktarır. Feed'den kalkan ürün pasife alınır (stok 0). Türkçe alan adları otomatik tanınır. |
| **Fiyat kuralları** | `satış = (alış + kargo + ek masraf) × (1 + kâr%) ÷ (1 − komisyon%)`, minimum kâr, x,90 yuvarlama, üstü çizili fiyat, stok tamponu. Pazaryeri / tedarikçi / kategori / fiyat aralığına göre öncelikli kurallar. |
| **Kategori eşleştirme** | Tedarikçi kategorisi → Trendyol kategorisi + zorunlu özellik değerleri + varsayılan marka. |
| **Ürün gönderme** | Seçilen ürünleri Trendyol **Ürün V2** servisiyle açar; batch sonucu ve onay/red durumunu takip eder. |
| **Fiyat & stok** | Tedarikçi stoğu/fiyatı değiştikçe yalnızca değişen ilanları Trendyol'a gönderir. İlan bazında fiyat sabitleme. |
| **Siparişler** | Trendyol **Sipariş V2** servisinden paketleri çeker, ürün/tedarikçiyle eşler, tahmini kârı hesaplar. Tedarikçiye gönderilecek sipariş metni + adres kopyalama, tedarik durumu takibi, paketi "Toplanıyor"a alma. |
| **Otomasyon** | `/api/cron` tüm adımları (feed → onay kontrolü → fiyat/stok → sipariş) çalıştırır. `vercel.json` 30 dakikada bir tetikler. |
| **Varyantlar** | Feed'deki renk/beden okunur; aynı model kodundaki ürünler tek ilanın varyantları olur. Kategori eşleştirmede "üründen al" ile her varyant kendi bedeniyle gönderilir. |
| **Stok koruması** | Feed güncellenince tükenen ürünlerin stoğu pazaryerinde hemen 0'a çekilir; kritik stok bildirimi gelir. |
| **Çoklu tedarikçi** | Aynı barkodu satan tedarikçilerden stokta olan en ucuzu ilana otomatik bağlanır. |
| **Rekabetçi fiyat** | Trendyol buybox bilgisi çekilir; rakip öndeyse minimum kârın altına inmeden fiyat önerilir/ayarlanır. |
| **Raporlar** | Kategori/tedarikçi/ürün bazında kâr; Trendyol hakedişiyle komisyon mutabakatı; Excel (CSV) dışa aktarma. |
| **İadeler & sorular** | Trendyol iadeleri ve müşteri soruları; iade onayı, tedarikçi iade süreci, yapay zekâ destekli cevap. |
| **Yapay zekâ** | Claude (`claude-opus-5-5`) ile ürün başlığı/açıklaması ve soru cevabı önerisi. Anahtar yoksa şablon modu. |
| **Excel** | Ürün/fiyat listesini CSV indir, düzenle, geri yükle (fiyat sabitleme, aktif/pasif). |
| **Ekip** | Sahip / Yönetici / Operatör / Görüntüleyici rolleri, e-posta ile davet, denetim kaydı. |
| **Arka plan işleri** | Kuyruk, ilerleme takibi, 3 kez otomatik yeniden deneme, başarısızlıkta bildirim. |
| **Bildirimler & PWA** | Uygulama içi bildirim zili; telefona uygulama olarak yükleme, çevrimdışı sayfası. |

Pazaryeri desteği: **Trendyol** tam · **Hepsiburada** beta (fiyat/stok + sipariş) · **n11** beta (REST: sipariş + fiyat/stok) · **Çiçeksepeti / Amazon TR** henüz bağlı değil (hesap eklenebilir).

## Kurulum (gerçek kullanım)

1. **Supabase projesi** oluşturun (supabase.com → New project).
2. **Şemayı uygulayın:** Supabase → SQL Editor'de sırayla `supabase/migrations/20261204000000_init.sql` ve `20261205000000_features.sql` dosyalarını çalıştırın.
3. **Ortam değişkenleri:** `.env.example` dosyasını `.env.local` olarak kopyalayıp doldurun
   (Supabase → Project Settings → API Keys: Project URL, publishable key, secret key).
4. Çalıştırın:

   ```bash
   npm install
   npm run dev
   ```

   http://localhost:3000 → kayıt olun → kurulum adımlarını izleyin.

> Supabase Auth'ta e-posta doğrulaması açıksa: Authentication → URL Configuration → Redirect URLs'e `http://localhost:3000/auth/callback` (ve canlı adresinizi) ekleyin.

## Trendyol bağlantısı

Satıcı Paneli → Hesap Bilgilerim → **Entegrasyon Bilgileri**: Satıcı ID, API Key, API Secret.
Panelde **Pazaryerleri → Hesap ekle** ile girin, ardından **Bağlantıyı test et**.

- İstekler `https://apigw.trendyol.com/integration/...` adresine `Basic` kimlik doğrulaması ve `User-Agent: {saticiId} - SelfIntegration` başlığıyla gider.
- Trendyol Ürün V1 ve Sipariş V1 servisleri 15 Ekim 2026'da kullanımdan kalktı; bu proje V2 servislerini kullanır.
- Limit: aynı endpoint'e 10 sn'de 50 istek. 429 alınırsa otomatik bekleyip tekrar dener.

## Güvenlik

- Tüm tablolarda **RLS** açık: her kullanıcı yalnızca kendi kayıtlarını görür.
- Pazaryeri API anahtarları (`marketplace_accounts.credentials`) tarayıcı rolüne **okunamaz** (sütun yetkisi kaldırıldı); yalnızca sunucu `SUPABASE_SECRET_KEY` ile okur.
- `SUPABASE_SECRET_KEY` ve `CRON_SECRET` asla `NEXT_PUBLIC_` ile başlamamalı.

## Canlıya alma (Vercel)

1. Projeyi GitHub'a gönderip Vercel'e import edin, `.env.example`'daki değişkenleri ekleyin.
2. `CRON_SECRET` tanımlı olduğunda Vercel Cron `/api/cron`'u (tam senkron, 30 dk) ve `/api/worker`'ı (iş kuyruğu, 5 dk) otomatik çağırır (Hobby planda cron günde 1 kez çalışır; sık senkron için Pro plan veya harici bir zamanlayıcı kullanın:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://alanadiniz.com/api/cron`).
3. Yapay zekâ için `ANTHROPIC_API_KEY` ekleyin (isteğe bağlı).
4. Büyük kataloglarda (on binlerce ürün) tek bir içe aktarma işi 5 dakikayı aşabilir; işler kuyrukta yeniden denenir, gerekirse ayrı bir worker sunucusunda `/api/worker` sürekli çağrılabilir.

> Trendyol ürün oluşturmada özellik (attributes) alanının biçimi dokümanın iki sayfasında farklı yazılmış; ilk canlı gönderimde doğrulayın (`src/lib/marketplaces/trendyol.ts`).

## Klasör yapısı

```
src/
  proxy.ts                    oturum yenileme + giriş yönlendirmesi
  lib/
    feeds/parse.ts            XML/JSON/CSV okuma, alan eşleştirme, normalize
    pricing.ts                fiyat & stok hesaplama
    sync.ts                   içe aktarma, ürün gönderme, onay, fiyat/stok, sipariş
    marketplaces/             trendyol.ts, hepsiburada.ts, n11.ts (ortak arayüz)
    supabase/                 server / browser / admin istemcileri
  app/
    login/                    giriş & kayıt
    (dashboard)/              panel sayfaları + actions.ts (server actions)
    api/cron/route.ts         zamanlanmış senkronizasyon
    api/worker/route.ts       arka plan iş kuyruğu
  components/                 arayüz bileşenleri (grafikler, 3B, menü, tema…)
supabase/migrations/          veritabanı şeması
docs/screenshots/             README görselleri
```

## Yol haritası

- Gerçek Supabase + Trendyol canlı bağlantı testleri
- Yeni sipariş bildirimleri: Telegram / WhatsApp / e-posta
- E-fatura entegrasyonu ve Trendyol'da “Faturalandı” durumu
- Çiçeksepeti ve Amazon TR entegrasyonları
