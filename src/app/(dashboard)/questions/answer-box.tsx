"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ActionForm } from "@/components/action-form";
import { Badge, Button } from "@/components/ui";
import { cx } from "@/lib/cx";
import { answerQuestion, suggestQuestionAnswer } from "../feature-actions";

export function AnswerBox({ id, initial }: { id: string; initial?: string | null }) {
  const [text, setText] = useState(initial ?? "");
  const [source, setSource] = useState<"ai" | "template" | null>(initial ? "ai" : null);
  const [pending, start] = useTransition();
  const len = text.trim().length;

  return (
    <ActionForm action={answerQuestion} submit="Cevabı gönder" size="sm" className="space-y-2" footer={<span className={cx("tabular text-xs", len < 10 || len > 2000 ? "text-red-600" : "text-zinc-400")}>{len} / 2000</span>}>
      <input type="hidden" name="id" value={id} />
      <div className="relative">
        <textarea
          name="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Cevabınızı yazın veya yapay zekâdan öneri alın…"
          aria-label="Cevap"
          className="block w-full rounded-xl border border-zinc-300 bg-surface px-3 py-2.5 text-sm shadow-sm placeholder:text-zinc-400 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15"
        />
        {pending && <div className="shimmer pointer-events-none absolute inset-0 rounded-xl" aria-hidden />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await suggestQuestionAnswer(id);
              if (r.ok && r.text) {
                setText(r.text);
                setSource(r.source ?? null);
                toast.success(r.message);
              } else toast.error(r.message);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles className="text-violet-600" aria-hidden />}
          {pending ? "Yazılıyor…" : "Yapay zekâ ile öner"}
        </Button>
        {source && <Badge tone={source === "ai" ? "violet" : "gray"}>{source === "ai" ? "Claude önerisi — kontrol edip gönderin" : "Şablon öneri"}</Badge>}
      </div>
    </ActionForm>
  );
}
