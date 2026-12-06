import { FlaskConical, LogOut, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { SearchBox } from "@/components/search-box";
import { NotificationBell, type BellItem } from "@/components/notification-bell";
import { cache, Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { Brand, MobileNav, MobileTabBar, MobileTabBarFallback, Nav, NavFallback, SidebarToggle, type NavCounts } from "@/components/nav";
import { LogoCube } from "@/components/three-d";
import { relativeTime } from "@/lib/format";
import { ThemeToggle } from "@/components/theme";
import { Skeleton } from "@/components/ui";
import { isDemo } from "@/lib/demo/store";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { resetDemo } from "./actions";

const getCounts = cache(async (): Promise<NavCounts> => {
  const supabase = await createClient();
  const [orders, problems, cats, maps, returns, questions] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("supplier_status", "pending").not("marketplace_status", "in", "(Cancelled,UnSupplied,Returned)"),
    supabase.from("listings").select("id", { count: "exact", head: true }).in("status", ["error", "rejected"]),
    supabase.from("product_category_counts").select("category_name").limit(2000),
    supabase.from("category_mappings").select("source_category"),
    supabase.from("returns").select("id", { count: "exact", head: true }).eq("supplier_status", "pending"),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("status", "WAITING_FOR_ANSWER"),
  ]);
  const mapped = new Set((maps.data ?? []).map((m) => m.source_category));
  return {
    orders: orders.count ?? 0,
    problems: problems.count ?? 0,
    unmapped: (cats.data ?? []).filter((c) => !mapped.has(c.category_name)).length,
    returns: returns.count ?? 0,
    questions: questions.count ?? 0,
  };
});

async function NavWithCounts() {
  return <Nav counts={await getCounts()} />;
}

async function Bell() {
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, kind, title, body, href, read_at, created_at").order("created_at", { ascending: false }).limit(15);
  return <NotificationBell items={(data ?? []) as BellItem[]} />;
}

async function TabBarWithCounts() {
  return <MobileTabBar counts={await getCounts()} />;
}

async function UserBox() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = String(data?.claims?.email ?? "");
  return (
    <div className="flex items-center gap-3 border-t border-zinc-200/80 px-4 py-3 collapsed:flex-col collapsed:gap-2 collapsed:px-2">
      <span className="relative shrink-0 rounded-full bg-gradient-to-br from-brand-500 via-amber-400 to-pink-500 p-[2px]" title={email}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-xs font-semibold uppercase text-zinc-800">{email.slice(0, 2)}</span>
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-emerald-500" aria-label="Çevrimiçi" />
      </span>
      <span className="min-w-0 flex-1 collapsed:hidden">
        <span className="block truncate text-sm font-medium text-zinc-800" title={email}>{email.split("@")[0]}</span>
        <span className="block truncate text-xs text-zinc-500">{email.split("@")[1] ?? ""}</span>
      </span>
      <form action={signOut}>
        <button className="rounded-lg p-2 text-zinc-500 transition hover:bg-red-50 hover:text-red-600" title="Çıkış yap" aria-label="Çıkış yap">
          <LogOut className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

/** Kenar menü altındaki canlı senkron durumu. */
async function SyncStatus() {
  const supabase = await createClient();
  const { data } = await supabase.from("sync_logs").select("created_at, status").order("created_at", { ascending: false }).limit(1);
  const last = data?.[0];
  const ok = !last || last.status !== "error";
  return (
    <Link href="/logs" className="group mx-3 mb-3 block overflow-hidden rounded-xl border border-zinc-200/80 bg-gradient-to-br from-zinc-50 to-surface p-3 transition hover:border-zinc-300 hover:shadow-md collapsed:hidden">
      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
        <span className={ok ? "live-dot h-2 w-2 rounded-full bg-emerald-500" : "h-2 w-2 rounded-full bg-red-500"} aria-hidden />
        {ok ? "Otomatik senkron açık" : "Son senkron hatalı"}
      </div>
      <div className="mt-1 text-xs text-zinc-500">Son işlem: {relativeTime(last?.created_at)}</div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-200/70">
        <div className="sync-bar h-full w-1/3 rounded-full bg-gradient-to-r from-brand-500 to-amber-400" />
      </div>
    </Link>
  );
}

const navWithCounts = (
  <Suspense fallback={<NavFallback />}>
    <NavWithCounts />
  </Suspense>
);

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen">
      <aside data-side className="sticky top-0 z-40 hidden h-screen w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-surface transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex collapsed:w-[76px]">
        {/* süs: üstte yumuşak turuncu ışık */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 overflow-hidden" aria-hidden>
          <div className="absolute -left-16 -top-24 h-56 w-56 rounded-full bg-orange-500/10 blur-3xl" />
        </div>
        <SidebarToggle />
        <div className="relative px-5 py-5 collapsed:px-[18px]"><Brand /></div>
        <div className="relative flex-1 overflow-y-auto overflow-x-hidden px-3 pb-6">{navWithCounts}</div>
        <Suspense><SyncStatus /></Suspense>
        <div className="px-4 pb-3 collapsed:px-3"><ThemeToggle /></div>
        <Suspense><UserBox /></Suspense>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b border-zinc-200 bg-surface/85 px-3 py-2.5 backdrop-blur-md sm:px-4 md:px-10">
          <Link href="/" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-700 shadow-md md:hidden" aria-label="Genel bakış">
            <LogoCube size={20} />
          </Link>
          <Suspense><MobileNav hideTrigger>{navWithCounts}</MobileNav></Suspense>
          <SearchBox />
          <div className="ml-auto flex items-center gap-2">
            <Suspense fallback={<span className="h-10 w-10 rounded-xl border border-zinc-200" />}><Bell /></Suspense>
            <Link href="/orders?supplier_status=pending" className="hidden h-10 items-center gap-2 rounded-xl border border-zinc-200 px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 sm:inline-flex" title="Tedarikçiye verilecek siparişler">
              <ShoppingBag className="h-4 w-4" aria-hidden />Siparişler
            </Link>
          </div>
        </header>

        {isDemo() && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-amber-200/70 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 sm:px-4 sm:text-sm md:px-10">
            <span className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 shrink-0" aria-hidden />
              <span><b className="font-semibold">Demo modu.</b> Veriler örnektir; pazaryerine hiçbir şey gönderilmez.</span>
            </span>
            <ActionForm action={resetDemo} submit="Verileri sıfırla" variant="ghost" size="sm" inline />
          </div>
        )}

        <main className="mx-auto w-full max-w-[1400px] px-3 pb-32 pt-5 sm:px-4 md:px-10 md:py-10">
          <Suspense fallback={<Skeleton />}>{children}</Suspense>
        </main>
        <Suspense fallback={<MobileTabBarFallback />}><TabBarWithCounts /></Suspense>
      </div>
    </div>
  );
}
