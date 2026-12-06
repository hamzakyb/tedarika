import { ActionForm } from "@/components/action-form";
import { Checkbox, FormSection, Input, Select, Textarea } from "@/components/ui";
import type { Supplier } from "@/lib/types";
import { saveSupplier } from "../actions";

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  return (
    <ActionForm action={saveSupplier} submit={supplier ? "Değişiklikleri kaydet" : "Kaydet ve alanları eşleştir"}>
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      <FormSection title="Feed bağlantısı" description="Tedarikçinizin bayi panelinden alacağınız XML / JSON / CSV ürün listesi adresi.">
        <Input label="Tedarikçi adı" name="name" required defaultValue={supplier?.name} placeholder="ör. ABC Toptan" />
        <Select label="Dosya formatı" name="feed_format" defaultValue={supplier?.feed_format ?? "xml"}>
          <option value="xml">XML</option>
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </Select>
        <Input wide label="Feed adresi" name="feed_url" type="url" required defaultValue={supplier?.feed_url} placeholder="https://tedarikci.com/xml/bayi.xml?key=…" help="Adres genellikle size özel bir anahtar içerir; kimseyle paylaşmayın." />
        <Input wide label="Ürün yolu" hint="isteğe bağlı" name="item_path" defaultValue={supplier?.item_path ?? ""} placeholder="ör. Urunler.Urun" help="Boş bırakırsanız ürün listesi otomatik bulunur." />
      </FormSection>
      <FormSection title="İletişim" description="Sipariş ekranında tedarikçiye hızlı ulaşmak için.">
        <Input label="E-posta" name="contact_email" type="email" defaultValue={supplier?.contact_email ?? ""} placeholder="siparis@tedarikci.com" />
        <Input label="Telefon" name="contact_phone" defaultValue={supplier?.contact_phone ?? ""} placeholder="0212 …" />
        <Textarea label="Notlar" name="notes" rows={2} defaultValue={supplier?.notes ?? ""} placeholder="Sipariş verme yöntemi, panel adresi, kargo anlaşması…" />
      </FormSection>
      {supplier && (
        <FormSection title="Otomasyon">
          <div className="sm:col-span-2">
            <Checkbox name="active" defaultChecked={supplier.active} label="Otomatik senkronizasyonda kullan" help="Açıkken ürün, fiyat ve stok bilgileri düzenli olarak bu feed'den güncellenir." />
          </div>
        </FormSection>
      )}
    </ActionForm>
  );
}
