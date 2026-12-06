import { Loader2, Play, RotateCcw, ScrollText, Workflow } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHero } from "@/components/hero";
import { ServerStack } from "@/components/three-d";
import { Badge, Card, EmptyState, Progress, TBody, THead, Table, Tabs, Td, Th } from "@/components/ui";
import { dateTime, relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { LOG_STATUS_LABEL, logTone } from "@/lib/tones";
import { JOB_KIND_LABEL, LOG_KIND_LABEL } from "@/lib/types";
import { retryJob, runQueueNow } from "../feature-actions";

type Job = {
  id: string;
  kind: string;
  title: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  total: number | null;
  attempts: number;
  max_attempts: number;
  run_at: string;
  started_at: string | null;
  finished_at: string | null;
  last_error: string | null;
  created_at: string;
};
const JOB_STATUS: Record<Job["status"], { label: string; tone: "gray" | "blue" | "green" | "red" }> = {
  queued: { label: "Sırada", tone: "gray" },
  running: { label: "Çalışıyor", tone: "blue" },
  done: { label: "Tamamlandı", tone: "green" },
  failed: { label: "Başarısız", tone: "red" },
};

export default async function LogsPage({ searchParams }: PageProps<"/logs">) {
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : typeof sp.status === "string" ? "errors" : "logs";
  const { supabase } = await requireUser();
  const [{ data: allData }, { data: jobsData }] = await Promise.all([
    supabase.from("sync_logs").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("jobs").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  const all = allData ?? [];
  const jobs = (jobsData ?? []) as Job[];
  const data = tab === "errors" ? all.filter((l) => l.status !== "success") : all;
  const activeJobs = jobs.filter((j) => j.status === "queued" || j.status === "running");

  return (
    <>
      <PageHero
        title="İşlem Kayıtları"
        description="Senkronizasyon geçmişi ve arka planda çalışan işler. Başarısız işler otomatik olarak 3 kez yeniden denenir."
        visual={<ServerStack size={104} />}
        stats={[
          { label: "Kayıt", value: all.length },
          { label: "Başarılı", value: all.filter((l) => l.status === "success").length, tone: "green" },
          { label: "Hata", value: all.filter((l) => l.status === "error").length, tone: all.some((l) => l.status === "error") ? "red" : undefined },
          { label: "Aktif iş", value: activeJobs.length, tone: activeJobs.length ? "orange" : undefined },
        ]}
      />
      <AutoRefresh active={tab === "jobs" && activeJobs.length > 0} />

      <Card flush>
        <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-1">
          <Tabs
            className="border-b-0"
            items={[
              { href: "/logs", label: "Tümü", active: tab === "logs" },
              { href: "/logs?tab=errors", label: "Hata ve uyarılar", count: all.filter((l) => l.status !== "success").length, active: tab === "errors", tone: "red" },
              { href: "/logs?tab=jobs", label: "Arka plan işleri", count: activeJobs.length || null, active: tab === "jobs", tone: "orange" },
            ]}
          />
          {tab === "jobs" && (
            <div className="mb-2">
              <ActionForm action={runQueueNow} submit={<><Play aria-hidden />Kuyruğu şimdi çalıştır</>} variant="secondary" size="sm" inline />
            </div>
          )}
        </div>
        <div className="border-t border-zinc-200" />

        {tab === "jobs" ? (
          jobs.length ? (
            <ul className="stagger divide-y divide-zinc-100">
              {jobs.map((j) => {
                const st = JOB_STATUS[j.status];
                const pct = j.total ? Math.round((j.progress / j.total) * 100) : j.status === "done" ? 100 : 0;
                const retrying = j.status === "queued" && j.attempts > 0;
                return (
                  <li key={j.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600">
                      {j.status === "running" ? <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden /> : <Workflow className="h-4 w-4" aria-hidden />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-zinc-900">{j.title}</span>
                        <Badge tone={st.tone}>{retrying ? `Yeniden denenecek (${j.attempts}/${j.max_attempts})` : st.label}</Badge>
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-500">
                        {JOB_KIND_LABEL[j.kind] ?? j.kind} · eklendi {relativeTime(j.created_at)}
                        {j.finished_at && ` · bitti ${relativeTime(j.finished_at)}`}
                        {retrying && ` · sonraki deneme ${dateTime(j.run_at)}`}
                      </div>
                      {(j.status === "running" || (j.total && j.status !== "failed")) && (
                        <div className="mt-2 flex items-center gap-3">
                          <div className="flex-1"><Progress value={pct} max={100} tone={j.status === "done" ? "green" : "brand"} label="İlerleme" /></div>
                          <span className="tabular text-xs text-zinc-500">{j.total ? `${j.progress}/${j.total}` : `%${pct}`}</span>
                        </div>
                      )}
                      {j.last_error && <p className="mt-1.5 text-xs text-red-700">{j.last_error}</p>}
                    </div>
                    {j.status === "failed" && (
                      <ActionForm action={retryJob} submit={<><RotateCcw aria-hidden />Yeniden dene</>} variant="secondary" size="sm" inline>
                        <input type="hidden" name="id" value={j.id} />
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon={Workflow} title="Henüz arka plan işi yok" description="Feed içe aktarma, senkronlar ve toplu yapay zekâ işleri burada ilerlemesiyle görünür." />
          )
        ) : data.length ? (
          <>
            <ul className="stagger divide-y divide-zinc-100 md:hidden">
              {data.map((l) => (
                <li key={l.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900">{LOG_KIND_LABEL[l.kind] ?? l.kind}</span>
                    <Badge tone={logTone(l.status)}>{LOG_STATUS_LABEL[l.status] ?? l.status}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-zinc-600">{l.message}</p>
                  <p className="mt-1 text-xs text-zinc-400">{relativeTime(l.created_at)}</p>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <Table>
                <THead><tr><Th>Zaman</Th><Th>İşlem</Th><Th>Sonuç</Th><Th>Ayrıntı</Th></tr></THead>
                <TBody>
                  {data.map((l) => (
                    <tr key={l.id} className="hover:bg-zinc-50">
                      <Td className="whitespace-nowrap"><span title={dateTime(l.created_at)}>{relativeTime(l.created_at)}</span></Td>
                      <Td className="whitespace-nowrap font-medium text-zinc-900">{LOG_KIND_LABEL[l.kind] ?? l.kind}</Td>
                      <Td><Badge tone={logTone(l.status)}>{LOG_STATUS_LABEL[l.status] ?? l.status}</Badge></Td>
                      <Td className="text-zinc-600">{l.message}</Td>
                    </tr>
                  ))}
                </TBody>
              </Table>
            </div>
          </>
        ) : (
          <EmptyState icon={ScrollText} title={tab === "errors" ? "Hata kaydı yok" : "Henüz işlem yok"} />
        )}
      </Card>
    </>
  );
}
