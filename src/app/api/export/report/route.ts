import type { NextRequest } from "next/server";
import { csvResponse, toCsv } from "@/lib/csv";
import { requireUser } from "@/lib/supabase/server";

/** Sipariş bazında kâr raporu (tahmini ve hakedişten gerçekleşen komisyon). */
export async function GET(request: NextRequest) {
  const days = Math.min(365, Math.max(1, Number(request.nextUrl.searchParams.get("days")) || 30));
  const { supabase } = await requireUser();
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const [{ data: orders }, { data: settlements }] = await Promise.all([
    supabase.from("orders").select("order_number, order_date, marketplace, marketplace_status, customer_name, total_amount, total_cost, estimated_profit, supplier_status").gte("order_date", since).order("order_date", { ascending: false }).limit(20000),
    supabase.from("settlements").select("order_number, commission_amount, seller_revenue, transaction_type"),
  ]);
  const rows: (string | number | null)[][] = [
    ["siparis_no", "tarih", "pazaryeri", "pazaryeri_durumu", "tedarik_durumu", "musteri", "tutar", "maliyet", "tahmini_kar", "gercek_komisyon", "hakedis", "gercek_kar"],
  ];
  for (const o of orders ?? []) {
    const st = (settlements ?? []).filter((s) => s.order_number === o.order_number && s.transaction_type === "Sale");
    const comm = st.length ? st.reduce((a, s) => a + Number(s.commission_amount ?? 0), 0) : null;
    const rev = st.length ? st.reduce((a, s) => a + Number(s.seller_revenue ?? 0), 0) : null;
    const real = rev != null && o.total_cost != null ? Math.round((rev - Number(o.total_cost)) * 100) / 100 : null;
    rows.push([o.order_number, o.order_date?.slice(0, 10) ?? "", o.marketplace, o.marketplace_status, o.supplier_status, o.customer_name, Number(o.total_amount), o.total_cost, o.estimated_profit, comm, rev, real]);
  }
  return csvResponse(`kar-raporu-${days}gun.csv`, toCsv(rows));
}
