"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { cx } from "@/lib/cx";
import { Button, type ButtonVariant } from "./ui";

export type ActionResult = { ok: boolean; message: string } | null;
type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

/** Server action'ı çalıştırır; sonucu bildirim (toast) olarak gösterir. */
export function ActionForm({
  action,
  children,
  submit,
  variant = "primary",
  size = "md",
  className,
  confirm,
  inline,
  footer,
  pendingLabel = "Çalışıyor…",
}: {
  action: Action;
  children?: ReactNode;
  submit: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  className?: string;
  confirm?: string;
  inline?: boolean;
  /** Butonun yanında gösterilecek ek içerik (ör. açıklama) */
  footer?: ReactNode;
  pendingLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  useEffect(() => {
    if (!state) return;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  return (
    <form
      action={formAction}
      className={cx(inline ? "inline-flex flex-wrap items-center gap-2" : "space-y-5", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      <div className={cx("flex flex-wrap items-center gap-3", inline && "contents")}>
        <Button type="submit" variant={variant} size={size} disabled={pending}>
          {pending ? <><Loader2 className="animate-spin" aria-hidden />{pendingLabel}</> : submit}
        </Button>
        {footer}
      </div>
    </form>
  );
}
