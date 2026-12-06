import { Sparkles, Wand2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Checkbox, Input, Textarea } from "@/components/ui";
import type { Product } from "@/lib/types";
import { generateContent, saveOptimized } from "../../feature-actions";

/** Yapay zekâ ile iyileştirilmiş başlık/açıklama: üret, düzenle, kullan. */
export function AiContentCard({ product, aiReady }: { product: Product; aiReady: boolean }) {
  const has = Boolean(product.optimized_title);
  return (
    <Card
      title="İçerik iyileştirme"
      icon={Sparkles}
      description={aiReady ? "Claude, tedarikçinin başlık ve açıklamasını Trendyol araması için yeniden yazar" : "Şablon modu — gerçek yapay zekâ için ANTHROPIC_API_KEY ekleyin"}
      actions={product.use_optimized && has ? <Badge tone="violet">Pazaryerinde kullanılıyor</Badge> : has ? <Badge>Taslak</Badge> : undefined}
    >
      <ActionForm action={generateContent} submit={<><Wand2 aria-hidden />{has ? "Yeniden üret" : "Yapay zekâ ile oluştur"}</>} variant={has ? "secondary" : "primary"} size="sm" inline pendingLabel="Yazılıyor…">
        <input type="hidden" name="id" value={product.id} />
      </ActionForm>

      {has && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-4 text-sm">
            <div className="mb-1 text-xs font-medium text-zinc-500">Tedarikçinin başlığı</div>
            <div className="text-zinc-700">{product.title}</div>
            <div className="mb-1 mt-3 text-xs font-medium text-zinc-500">Tedarikçinin açıklaması</div>
            <p className="line-clamp-6 text-zinc-600">{(product.description ?? "—").replace(/<[^>]+>/g, " ")}</p>
          </div>
          <ActionForm action={saveOptimized} submit="Kaydet" size="sm">
            <input type="hidden" name="id" value={product.id} />
            <Input label="Yeni başlık" hint={`${product.optimized_title?.length ?? 0}/100`} name="optimized_title" maxLength={100} defaultValue={product.optimized_title ?? ""} wide />
            <Textarea label="Yeni açıklama (HTML)" name="optimized_description" rows={7} defaultValue={product.optimized_description ?? ""} className="font-mono text-xs" />
            <Checkbox name="use_optimized" defaultChecked={product.use_optimized} label="Pazaryerine gönderirken bu içeriği kullan" help="Kapalıysa tedarikçinin içeriği gönderilir" />
          </ActionForm>
        </div>
      )}
    </Card>
  );
}
