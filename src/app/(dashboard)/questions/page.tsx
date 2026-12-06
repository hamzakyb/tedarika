import { Download, MessageCircleQuestion, UserRound } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { PageHero } from "@/components/hero";
import { Storefront } from "@/components/three-d";
import { Badge, Card, EmptyState, Tabs, Thumb } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { QUESTION_STATUS_LABEL } from "@/lib/types";
import { startJob } from "../feature-actions";
import { AnswerBox } from "./answer-box";

type Q = {
  id: string;
  product_name: string | null;
  product_id: string | null;
  image_url: string | null;
  customer_name: string | null;
  text: string;
  status: string;
  asked_at: string | null;
  answer_text: string | null;
  answered_at: string | null;
  ai_suggestion: string | null;
};

export default async function QuestionsPage({ searchParams }: PageProps<"/questions">) {
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "waiting";
  const { supabase } = await requireUser();
  const [{ data }, { data: accounts }] = await Promise.all([
    supabase.from("questions").select("*").order("asked_at", { ascending: false }).limit(300),
    supabase.from("marketplace_accounts").select("id, name").eq("active", true).eq("marketplace", "trendyol"),
  ]);
  const all = (data ?? []) as Q[];
  const waiting = all.filter((q) => q.status === "WAITING_FOR_ANSWER");
  const answered = all.filter((q) => q.status === "ANSWERED");
  const list = tab === "answered" ? answered : tab === "all" ? all : waiting;
  const times = answered.filter((q) => q.asked_at && q.answered_at).map((q) => (new Date(q.answered_at!).getTime() - new Date(q.asked_at!).getTime()) / 3600_000);
  const avgHours = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;

  return (
    <>
      <PageHero
        accent="violet"
        title="Müşteri Soruları"
        description="Ürün sayfalarına gelen soruları tek yerden cevaplayın. Yapay zekâ ürün bilgisine göre cevap önerir; siz kontrol edip gönderirsiniz."
        visual={<Storefront size={104} />}
        actions={
          accounts?.[0] && (
            <ActionForm action={startJob} submit={<><Download aria-hidden />Soruları çek</>} inline>
              <input type="hidden" name="kind" value="sync_questions" />
              <input type="hidden" name="accountId" value={accounts[0].id} />
            </ActionForm>
          )
        }
        stats={[
          { label: "Cevap bekleyen", value: waiting.length, tone: waiting.length ? "orange" : "green" },
          { label: "Cevaplanan", value: answered.length, tone: "green" },
          { label: "Ort. cevap süresi (saat)", value: Math.round(avgHours * 10) / 10, tone: "blue" },
        ]}
      />

      <Card flush>
        <div className="px-5 pt-1">
          <Tabs
            className="border-b-0"
            items={[
              { href: "/questions", label: "Cevap bekleyen", count: waiting.length, active: tab === "waiting", tone: "orange" },
              { href: "/questions?tab=answered", label: "Cevaplanan", count: answered.length, active: tab === "answered" },
              { href: "/questions?tab=all", label: "Tümü", count: all.length, active: tab === "all" },
            ]}
          />
        </div>
        <div className="border-t border-zinc-200" />
        {list.length ? (
          <ul className="stagger divide-y divide-zinc-100">
            {list.map((q) => (
              <li key={q.id} className="px-5 py-5">
                <div className="flex items-start gap-3">
                  <Thumb src={q.image_url} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-zinc-900">{q.product_name ?? "Ürün"}</span>
                      <Badge tone={q.status === "WAITING_FOR_ANSWER" ? "orange" : q.status === "ANSWERED" ? "green" : "red"}>{QUESTION_STATUS_LABEL[q.status] ?? q.status}</Badge>
                    </div>
                    {/* soru balonu */}
                    <div className="mt-3 flex items-start gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500"><UserRound className="h-4 w-4" aria-hidden /></span>
                      <div className="max-w-xl rounded-2xl rounded-tl-sm bg-zinc-100 px-3.5 py-2.5 text-sm text-zinc-900">
                        {q.text}
                        <div className="mt-1 text-[11px] text-zinc-500">{q.customer_name ?? "Müşteri"} · {relativeTime(q.asked_at)}</div>
                      </div>
                    </div>
                    {q.answer_text ? (
                      <div className="mt-2 flex justify-end">
                        <div className="max-w-xl rounded-2xl rounded-tr-sm bg-brand-600 px-3.5 py-2.5 text-sm text-white">
                          {q.answer_text}
                          <div className="mt-1 text-[11px] text-white/70">Siz · {relativeTime(q.answered_at)}</div>
                        </div>
                      </div>
                    ) : (
                      q.status === "WAITING_FOR_ANSWER" && (
                        <div className="mt-3 sm:ml-9">
                          <AnswerBox id={q.id} initial={q.ai_suggestion} />
                        </div>
                      )
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={MessageCircleQuestion} title={tab === "waiting" ? "Cevap bekleyen soru yok" : "Soru yok"} description="Yeni sorular otomatik senkronla buraya düşer ve bildirim gelir." />
        )}
      </Card>
      <p className="mt-4 text-xs text-zinc-500">Pazaryeri kuralı: cevaplarda telefon, e-posta veya dış bağlantı paylaşmayın. Cevaplar Trendyol incelemesinden sonra yayınlanır.</p>
    </>
  );
}
