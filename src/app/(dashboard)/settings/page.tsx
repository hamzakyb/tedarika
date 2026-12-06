import { Bot, Download, FileSpreadsheet, Smartphone, Timer } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { PageHero } from "@/components/hero";
import { InstallAppButton } from "@/components/pwa";
import { ServerStack } from "@/components/three-d";
import { Alert, Badge, Card, Checkbox, FormSection, Input } from "@/components/ui";
import { aiAvailable } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/supabase/server";
import { ROLE_LABEL, ROLE_RANK } from "@/lib/types";
import { saveSettings } from "../feature-actions";
import { ImportCsvForm } from "../products/import-csv";

export default async function SettingsPage() {
  const ctx = await requireUser();
  const settings = await getSettings(ctx.supabase, ctx.userId);
  const canEdit = ROLE_RANK[ctx.role] >= ROLE_RANK.admin;
  const ai = aiAvailable();

  return (
    <>
      <PageHero
        title="Ayarlar"
        description="Otomasyonun nasıl davranacağını belirleyin: stok koruması, tedarikçi seçimi, rekabetçi fiyat ve yapay zekâ."
        visual={<ServerStack size={104} />}
        stats={[
          { label: "Kritik stok eşiği", value: settings.low_stock_threshold },
          { label: "Rekabet adımı (₺)", value: Number(settings.buybox_step), format: "tl", tone: "orange" },
        ]}
      />

      {!canEdit && <div className="mb-6"><Alert tone="info" title={`Rolünüz: ${ROLE_LABEL[ctx.role]}`}>Ayarları yalnızca sahip ve yöneticiler değiştirebilir.</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Otomasyon" className="lg:col-span-2">
          <ActionForm action={saveSettings} submit="Ayarları kaydet">
            <FormSection title="Stok koruması" description="Tedarikçide biten ürünü satmaya devam etmeyin; iptal ve puan cezası yemeyin.">
              <Input label="Kritik stok eşiği" name="low_stock_threshold" type="number" min={0} defaultValue={settings.low_stock_threshold} help="Bu adede düşen ürünler için bildirim gelir" disabled={!canEdit} />
              <div className="self-end pb-1">
                <Checkbox name="auto_push_after_import" defaultChecked={settings.auto_push_after_import} disabled={!canEdit} label="Tükenince stoğu hemen 0'a çek" help="Feed güncellenir güncellenmez pazaryerine gönderilir" />
              </div>
            </FormSection>
            <FormSection title="Çoklu tedarikçi" description="Aynı barkodu birden fazla tedarikçi satıyorsa ilan otomatik olarak en iyi teklife bağlanır.">
              <div className="sm:col-span-2">
                <Checkbox name="auto_best_offer" defaultChecked={settings.auto_best_offer} disabled={!canEdit} label="Stokta olan en ucuz tedarikçiyi otomatik seç" help="Geçişler bildirim olarak gelir; siparişler yeni tedarikçiye yönlenir" />
              </div>
            </FormSection>
            <FormSection title="Rekabetçi fiyat" description="Trendyol'da aynı ürünü satan rakip öndeyse fiyatınızı minimum kârın altına inmeden düşürür.">
              <div className="sm:col-span-2">
                <Checkbox name="buybox_auto" defaultChecked={settings.buybox_auto} disabled={!canEdit} label="Fiyatı otomatik ayarla" help="Kapalıyken yalnızca öneri gösterilir (Fiyat Kuralları › Rekabet)" />
              </div>
              <Input label="Rakipten ne kadar ucuz (₺)" name="buybox_step" type="number" step="0.01" min={0.01} defaultValue={settings.buybox_step} disabled={!canEdit} />
            </FormSection>
          </ActionForm>
        </Card>

        <div className="space-y-6">
          <Card title="Yapay zekâ" icon={Bot}>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-zinc-600">Durum</span>
                {ai ? <Badge tone="green">Claude bağlı</Badge> : <Badge tone="yellow">Şablon modu</Badge>}
              </div>
              <p className="text-zinc-500">
                {ai
                  ? "Ürün başlık/açıklama iyileştirme ve müşteri sorusu cevap önerileri Claude ile üretiliyor."
                  : "Gerçek yapay zekâ için sunucuya ANTHROPIC_API_KEY ortam değişkenini ekleyin. O zamana kadar kurallı şablonlar kullanılır."}
              </p>
            </div>
          </Card>
          <Card title="Excel" icon={FileSpreadsheet}>
            <div className="space-y-4 text-sm">
              <a href="/api/export/products" className="inline-flex items-center gap-2 font-medium text-brand-700 hover:underline"><Download className="h-4 w-4" aria-hidden />Ürünleri Excel&apos;e aktar</a>
              <ImportCsvForm />
            </div>
          </Card>
          <Card title="Telefona yükle" icon={Smartphone}>
            <p className="mb-3 text-sm text-zinc-500">Paneli telefonunuza uygulama gibi yükleyin: ana ekran ikonu, tam ekran, hızlı açılış.</p>
            <InstallAppButton />
          </Card>
          <Card title="Zamanlama" icon={Timer}>
            <ul className="space-y-1.5 text-sm text-zinc-600">
              <li>Tam senkron (feed, onay, fiyat/stok, sipariş, iade, soru, rekabet): <b>30 dakikada bir</b></li>
              <li>Arka plan iş kuyruğu: <b>5 dakikada bir</b></li>
              <li>Başarısız işler 3 kez yeniden denenir</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
