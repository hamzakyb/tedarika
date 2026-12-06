import { CheckCircle2, Package } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { ParcelBox } from "@/components/three-d";
import { Input } from "@/components/ui";
import { signIn, signUp } from "./actions";

const FEATURES = [
  "Tedarikçi XML feed'inden otomatik ürün, fiyat ve stok",
  "Komisyon ve kargoya göre kârlı fiyat hesaplama",
  "Trendyol'a toplu ürün gönderme ve onay takibi",
  "Siparişleri tedarikçiye tek ekrandan iletme",
];

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-[#141416] p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600"><Package className="h-5 w-5" aria-hidden /></span>
          <span className="font-semibold">Dropship Panel</span>
        </div>
        <div>
          <ParcelBox size={120} className="mb-14 ml-6" />
          <h1 className="max-w-md text-3xl font-semibold leading-tight tracking-tight text-balance">Pazaryeri satışlarınızı tek panelden yönetin.</h1>
          <ul className="mt-8 space-y-3">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-3 text-[#d4d4d8]"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-500" aria-hidden />{f}</li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-[#8b8b95]">Trendyol · Hepsiburada · n11</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white"><Package className="h-5 w-5" aria-hidden /></span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Giriş yapın</h2>
          <p className="mt-1 text-sm text-zinc-500">Panelinize erişmek için e-posta ve şifrenizi girin.</p>
          <ActionForm action={signIn} submit="Giriş yap" className="mt-8 space-y-4 [&_button[type=submit]]:w-full">
            <Input label="E-posta" name="email" type="email" required autoComplete="email" placeholder="ornek@firma.com" />
            <Input label="Şifre" name="password" type="password" required autoComplete="current-password" minLength={6} />
          </ActionForm>
          <details className="mt-8 rounded-lg border border-zinc-200 bg-surface text-sm">
            <summary className="cursor-pointer px-4 py-3 font-medium text-zinc-700">Hesabınız yok mu? Kayıt olun</summary>
            <div className="border-t border-zinc-200 p-4">
              <ActionForm action={signUp} submit="Hesap oluştur" variant="secondary" className="space-y-4 [&_button[type=submit]]:w-full">
                <Input label="E-posta" name="email" type="email" required autoComplete="email" />
                <Input label="Şifre" name="password" type="password" required minLength={8} autoComplete="new-password" help="En az 8 karakter" />
              </ActionForm>
            </div>
          </details>
        </div>
      </section>
    </main>
  );
}
