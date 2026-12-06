import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { BackButton } from "./back-button";
import { CountUp, type CountFormat } from "./count-up";
import { CardShell } from "./card-shell";
import { Tilt } from "./three-d";

import { cx } from "@/lib/cx";
export { cx };

/* ------------------------------------------------------------------ */
/* Sayfa başlığı                                                       */
/* ------------------------------------------------------------------ */
export type Crumb = { href: string; label: string };

export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  meta,
  back,
  visual,
}: {
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
  meta?: ReactNode;
  /** Geri butonunun gideceği yedek adres; false ise buton gösterilmez. Varsayılan: son kırıntı veya "/" */
  back?: string | false;
  /** Başlığın sağında gösterilecek küçük 3D görsel */
  visual?: ReactNode;
}) {
  const fallback = back === false ? null : back ?? breadcrumbs?.at(-1)?.href ?? "/";
  return (
    <header className="animate-enter mb-8">
      {(fallback || breadcrumbs) && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {fallback && <BackButton fallback={fallback} />}
          {breadcrumbs && (
            <nav aria-label="Konum" className="flex items-center gap-1 text-sm text-zinc-500">
              {breadcrumbs.map((b) => (
                <span key={b.href} className="flex items-center gap-1">
                  <Link href={b.href} className="hover:text-zinc-900">{b.label}</Link>
                  <ChevronRight className="h-3.5 w-3.5 text-zinc-400" aria-hidden />
                </span>
              ))}
            </nav>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-5">
          {visual && <div className="hidden shrink-0 sm:block">{visual}</div>}
          <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 text-balance">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-zinc-500">{description}</p>}
          {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Kart                                                                */
/* ------------------------------------------------------------------ */
export function Card({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
  flush,
  footer,
}: {
  title?: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
  footer?: ReactNode;
}) {
  return (
    <CardShell
      className={cx(
        "animate-enter group/card relative overflow-hidden rounded-xl border border-zinc-200/80 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[box-shadow,border-color,transform] duration-300 hover:border-zinc-300 hover:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.18)]",
        className,
      )}
    >
      {/* üst kenarda beliren gradyan çizgi */}
      <span className="pointer-events-none absolute inset-x-0 top-0 h-px origin-center scale-x-0 bg-gradient-to-r from-transparent via-brand-500 to-transparent opacity-0 transition duration-500 group-hover/card:scale-x-100 group-hover/card:opacity-100" aria-hidden />
      {(title || actions) && (
        <header className="relative flex items-start justify-between gap-3 border-b border-zinc-100 bg-gradient-to-b from-zinc-50/70 to-transparent px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {Icon ? (
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-50 to-zinc-100 text-brand-600 ring-1 ring-black/5 transition-transform duration-300 group-hover/card:-rotate-6 group-hover/card:scale-110">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
            ) : (
              <span className="mt-1 h-4 w-1 shrink-0 rounded-full bg-gradient-to-b from-brand-500 to-amber-400 transition-all duration-300 group-hover/card:h-5" aria-hidden />
            )}
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-zinc-900">{title}</h2>
              {description && <p className="mt-0.5 text-sm text-zinc-500">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx("relative", flush ? "" : "p-5")}>{children}</div>
      {footer && <footer className="relative border-t border-zinc-100 bg-zinc-50/60 px-5 py-3">{footer}</footer>}
    </CardShell>
  );
}

/** Form içindeki mantıksal grup: sol tarafta başlık/açıklama, sağda alanlar. */
export function FormSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-4 border-b border-zinc-100 py-6 first:pt-0 last:border-0 last:pb-0 md:grid-cols-3">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
        {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 md:col-span-2">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Butonlar                                                            */
/* ------------------------------------------------------------------ */
const btnBase =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0";
const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-9 px-3.5 text-sm" };
const variants = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700",
  secondary: "border border-zinc-300 bg-surface text-zinc-800 shadow-sm hover:bg-zinc-50",
  danger: "border border-red-200 bg-surface text-red-700 hover:bg-red-50",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
  dark: "bg-ink text-on-ink hover:opacity-90",
};
export type ButtonVariant = keyof typeof variants;

export function Button({ variant = "primary", size = "md", className, ...props }: ComponentProps<"button"> & { variant?: ButtonVariant; size?: keyof typeof sizes }) {
  return <button className={cx(btnBase, sizes[size], variants[variant], className)} {...props} />;
}

export function LinkButton({ variant = "primary", size = "md", className, ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: keyof typeof sizes }) {
  return <Link className={cx(btnBase, sizes[size], variants[variant], className)} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Rozet                                                               */
/* ------------------------------------------------------------------ */
const tones = {
  gray: "bg-zinc-100 text-zinc-700",
  green: "bg-emerald-50 text-emerald-700",
  yellow: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700",
  blue: "bg-sky-50 text-sky-700",
  orange: "bg-brand-50 text-brand-700",
  violet: "bg-violet-50 text-violet-700",
  teal: "bg-teal-50 text-teal-700",
  pink: "bg-pink-50 text-pink-700",
};
export type Tone = keyof typeof tones;
const dots: Record<Tone, string> = {
  gray: "bg-zinc-400",
  green: "bg-emerald-500",
  yellow: "bg-amber-500",
  red: "bg-red-500",
  blue: "bg-sky-500",
  orange: "bg-orange-500",
  violet: "bg-violet-500",
  teal: "bg-teal-500",
  pink: "bg-pink-500",
};

export function Badge({ tone = "gray", children, title, dot = true }: { tone?: Tone; children: ReactNode; title?: string; dot?: boolean }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", tones[tone])}>
      {dot && <span className={cx("h-1.5 w-1.5 rounded-full", dots[tone])} aria-hidden />}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Form alanları                                                       */
/* ------------------------------------------------------------------ */
export function Label({ children, hint, required }: { children: ReactNode; hint?: ReactNode; required?: boolean }) {
  return (
    <span className="mb-1.5 block text-sm font-medium text-zinc-800">
      {children}
      {required && <span className="text-red-600"> *</span>}
      {hint && <span className="ml-1.5 font-normal text-zinc-400">{hint}</span>}
    </span>
  );
}

const inputCls =
  "block h-9 w-full rounded-lg border border-zinc-300 bg-surface px-3 text-sm text-zinc-900 shadow-sm placeholder:text-zinc-400 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15 disabled:bg-zinc-50 disabled:text-zinc-500";

type FieldExtras = { label?: ReactNode; hint?: ReactNode; help?: ReactNode; wide?: boolean };

function Field({ label, hint, help, wide, required, children }: FieldExtras & { required?: boolean; children: ReactNode }) {
  if (!label && !help) return <>{children}</>;
  return (
    <label className={cx("block", wide && "sm:col-span-2")}>
      {label && <Label hint={hint} required={required}>{label}</Label>}
      {children}
      {help && <span className="mt-1.5 block text-xs text-zinc-500">{help}</span>}
    </label>
  );
}

export function Input({ label, hint, help, wide, className, ...props }: ComponentProps<"input"> & FieldExtras) {
  return (
    <Field label={label} hint={hint} help={help} wide={wide} required={props.required}>
      <input className={cx(inputCls, className)} {...props} />
    </Field>
  );
}

export function Select({ label, hint, help, wide, className, children, ...props }: ComponentProps<"select"> & FieldExtras) {
  return (
    <Field label={label} hint={hint} help={help} wide={wide} required={props.required}>
      <select className={cx(inputCls, "pr-8", className)} {...props}>{children}</select>
    </Field>
  );
}

export function Textarea({ label, hint, help, wide = true, className, ...props }: ComponentProps<"textarea"> & FieldExtras) {
  return (
    <Field label={label} hint={hint} help={help} wide={wide}>
      <textarea className={cx(inputCls, "h-auto py-2", className)} {...props} />
    </Field>
  );
}

export function Checkbox({ label, help, className, ...props }: ComponentProps<"input"> & { label: ReactNode; help?: ReactNode }) {
  return (
    <label className={cx("flex items-start gap-2.5 text-sm", className)}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-brand-600" {...props} />
      <span>
        <span className="font-medium text-zinc-800">{label}</span>
        {help && <span className="block text-xs text-zinc-500">{help}</span>}
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Tablo                                                               */
/* ------------------------------------------------------------------ */
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">{children}</table>
    </div>
  );
}
export function THead({ children }: { children: ReactNode }) {
  return <thead className="border-b border-zinc-200 bg-zinc-50/70">{children}</thead>;
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cx("whitespace-nowrap px-4 py-2.5 text-left text-xs font-medium text-zinc-500", className)}>{children}</th>;
}
export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={cx("px-4 py-3 align-middle text-zinc-700", className)}>{children}</td>;
}
export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="stagger divide-y divide-zinc-100">{children}</tbody>;
}

/* ------------------------------------------------------------------ */
/* Boş durum                                                           */
/* ------------------------------------------------------------------ */
export function EmptyState({ icon: Icon, title, description, action }: { icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="float-y mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
      )}
      <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-zinc-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Geriye dönük uyumluluk */
export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500">{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Sekmeler (bağlantı tabanlı)                                         */
/* ------------------------------------------------------------------ */
export type TabItem = { href: string; label: string; count?: number | null; active?: boolean; tone?: Tone };

export function Tabs({ items, className }: { items: TabItem[]; className?: string }) {
  return (
    <nav className={cx("-mb-px flex gap-1 overflow-x-auto border-b border-zinc-200", className)} aria-label="Sekmeler">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cx(
            "flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
            t.active ? "border-brand-600 text-zinc-900" : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800",
          )}
        >
          {t.label}
          {t.count != null && (
            <span
              className={cx(
                "tabular rounded-full px-1.5 py-px text-xs",
                t.active ? "bg-brand-100 text-brand-800" : t.tone === "orange" && t.count > 0 ? "bg-brand-50 text-brand-700" : t.tone === "red" && t.count > 0 ? "bg-red-50 text-red-700" : "bg-zinc-100 text-zinc-600",
              )}
            >
              {t.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* İstatistik                                                          */
/* ------------------------------------------------------------------ */
export function Stat({
  label,
  value,
  count,
  sub,
  icon: Icon,
  tone,
  href,
  chart,
}: {
  label: string;
  value?: ReactNode;
  /** Sayıyı animasyonla saydırmak için */
  count?: { value: number; format?: CountFormat };
  sub?: ReactNode;
  icon?: LucideIcon;
  tone?: "orange" | "green" | "red";
  href?: string;
  /** Küçük grafik (ör. sparkline) */
  chart?: ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-zinc-500">{label}</span>
        {Icon && (
          <span className={cx("flex h-7 w-7 items-center justify-center rounded-md", tone === "green" ? "bg-emerald-50 text-emerald-600" : tone === "red" ? "bg-red-50 text-red-600" : tone === "orange" ? "bg-brand-50 text-brand-600" : "bg-zinc-100 text-zinc-500")}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className={cx("tabular text-2xl font-semibold tracking-tight", tone === "green" ? "text-emerald-700" : tone === "red" ? "text-red-700" : tone === "orange" ? "text-brand-700" : "text-zinc-900")}>
          {count ? <CountUp value={count.value} format={count.format} /> : value}
        </div>
        {chart && <div className="w-24 shrink-0">{chart}</div>}
      </div>
      {sub && <div className="mt-1 text-xs text-zinc-500">{sub}</div>}
    </>
  );
  const cls = "card-spot animate-enter relative block overflow-hidden rounded-xl border border-zinc-200/80 bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[box-shadow,border-color] duration-300 hover:border-zinc-300 hover:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.2)]";
  return (
    <Tilt max={5}>
      {href ? <Link href={href} className={cx(cls, "h-full transition duration-200 hover:border-zinc-300 hover:shadow-md")}>{body}</Link> : <div className={cx(cls, "h-full")}>{body}</div>}
    </Tilt>
  );
}

/* ------------------------------------------------------------------ */
/* Diğer                                                               */
/* ------------------------------------------------------------------ */
export function Progress({ value, max, tone = "brand", label }: { value: number; max: number; tone?: "brand" | "green"; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
      <div className={cx("animate-grow-x h-full origin-left rounded-full transition-[width] duration-700", tone === "green" ? "bg-emerald-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function DescriptionList({ items, cols = 2 }: { items: [ReactNode, ReactNode][]; cols?: 2 | 3 }) {
  return (
    <dl className={cx("grid gap-x-6 gap-y-4 text-sm", cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
      {items.map(([k, v], i) => (
        <div key={i}>
          <dt className="text-xs font-medium text-zinc-500">{k}</dt>
          <dd className="mt-1 text-zinc-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Alert({ tone = "info", title, children, action }: { tone?: "info" | "warning" | "danger" | "success"; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const t = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    danger: "border-red-200 bg-red-50 text-red-900",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  }[tone];
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm", t)} role={tone === "danger" ? "alert" : undefined}>
      <div>
        {title && <div className="font-medium">{title}</div>}
        {children && <div className={cx(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Yükleniyor">
      <div className="space-y-2">
        <div className="shimmer h-7 w-56 rounded-md bg-zinc-200/80" />
        <div className="shimmer h-4 w-80 rounded bg-zinc-200/60" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="shimmer h-28 rounded-xl border border-zinc-200/60 bg-surface" />)}
      </div>
      <div className="shimmer h-80 rounded-xl border border-zinc-200/60 bg-surface" />
    </div>
  );
}

export function Thumb({ src, size = 40 }: { src?: string | null; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-100" style={{ width: size, height: size }} />
  );
}
