import { ParcelBox } from "@/components/three-d";
import { Card, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Card>
      <div className="flex flex-col items-center px-6 py-12 text-center">
        <ParcelBox size={88} className="mb-6" />
        <h3 className="text-base font-semibold text-zinc-900">Kayıt bulunamadı</h3>
        <p className="mt-1 max-w-sm text-sm text-zinc-500">Aradığınız kayıt silinmiş veya hiç var olmamış olabilir. Üstteki aramayı kullanabilirsiniz.</p>
        <div className="mt-5"><LinkButton href="/" variant="secondary">Genel bakışa dön</LinkButton></div>
      </div>
    </Card>
  );
}
