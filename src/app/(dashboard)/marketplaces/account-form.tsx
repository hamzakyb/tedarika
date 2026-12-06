import { ActionForm } from "@/components/action-form";
import { Checkbox, FormSection, Input, Select } from "@/components/ui";
import { MARKETPLACES, type MarketplaceAccount } from "@/lib/types";
import { saveAccount } from "../actions";

export function AccountForm({ account }: { account?: MarketplaceAccount }) {
  const s = account?.settings ?? {};
  const keep = account ? "•••••••• (değiştirmek için yazın)" : "";
  return (
    <ActionForm action={saveAccount} submit={account ? "Değişiklikleri kaydet" : "Hesabı bağla"}>
      {account && <input type="hidden" name="id" value={account.id} />}
      <FormSection title="Mağaza" description="Hangi pazaryerindeki hangi mağazayı bağladığınız.">
        <Select label="Pazaryeri" name="marketplace" defaultValue={account?.marketplace ?? "trendyol"} disabled={!!account}>
          {MARKETPLACES.map((m) => <option key={m.id} value={m.id}>{m.label}{m.beta ? " (beta)" : m.soon ? " (yakında)" : ""}</option>)}
        </Select>
        <Input label="Hesap adı" name="name" required defaultValue={account?.name ?? ""} placeholder="ör. Trendyol Mağazam" help="Panelde görünecek ad" />
        <Input label="Satıcı ID" hint="Merchant ID" name="seller_id" required defaultValue={account?.seller_id ?? ""} placeholder="ör. 123456" />
        <Select label="Ortam" name="environment" defaultValue={account?.environment ?? "prod"}>
          <option value="prod">Canlı</option>
          <option value="stage">Test (stage) — IP yetkisi gerekir</option>
        </Select>
      </FormSection>
      <FormSection
        title="API bilgileri"
        description={<>Trendyol: Satıcı Paneli → Hesap Bilgilerim → <b>Entegrasyon Bilgileri</b>. Anahtarlar yalnızca sunucuda saklanır, tarayıcıya gönderilmez.</>}
      >
        <Input label="API Key" hint="n11: appKey" name="apiKey" autoComplete="off" placeholder={keep} help="Hepsiburada'da gerekmez" />
        <Input label="API Secret" hint="n11: appSecret" name="apiSecret" type="password" autoComplete="new-password" placeholder={keep} />
        <Input wide label="Entegratör kullanıcı adı" hint="yalnızca Hepsiburada" name="username" autoComplete="off" placeholder={account ? "(değiştirmek için yazın)" : ""} />
      </FormSection>
      <FormSection title="Gönderim ayarları" description="Ürün oluştururken kullanılır. Boş bırakılanlar pazaryeri varsayılanını kullanır.">
        <Input label="Kargo firması kodları" name="cargo_providers" defaultValue={s.cargoProviders?.join(",") ?? ""} placeholder="ör. TEX" help="Birden fazlaysa virgülle ayırın" />
        <Input label="Kargoya teslim süresi (gün)" name="delivery_duration" type="number" min={0} defaultValue={s.deliveryDuration ?? ""} placeholder="ör. 2" />
        <Input label="Sevkiyat adres ID" name="shipment_address_id" type="number" defaultValue={s.shipmentAddressId ?? ""} />
        <Input label="İade adres ID" name="returning_address_id" type="number" defaultValue={s.returningAddressId ?? ""} />
      </FormSection>
      {account && (
        <FormSection title="Otomasyon">
          <div className="sm:col-span-2">
            <Checkbox name="active" defaultChecked={account.active} label="Otomatik senkronizasyonda kullan" help="Fiyat/stok gönderimi, onay kontrolü ve sipariş çekme düzenli olarak çalışır." />
          </div>
        </FormSection>
      )}
    </ActionForm>
  );
}
