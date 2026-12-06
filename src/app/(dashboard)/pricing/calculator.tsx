"use client";

import { useState } from "react";
import { PriceBar } from "@/components/charts";
import { cx } from "@/components/ui";
import { tl } from "@/lib/format";
import { calculatePrice, DEFAULT_RULE } from "@/lib/pricing";
import type { PricingRule } from "@/lib/types";

export function Calculator({ rules }: { rules: PricingRule[] }) {
  const [cost, setCost] = useState(100);
  const [ruleId, setRuleId] = useState(rules[0]?.id ?? "default");
  const rule = rules.find((r) => r.id === ruleId) ?? DEFAULT_RULE;
  const r = calculatePrice(cost || 0, rule);
  const row = (label: string, value: string, cls?: string) => (
    <div className="flex justify-between py-1.5">
      <dt className="text-zinc-500">{label}</dt>
      <dd className={cx("tabular", cls ?? "text-zinc-800")}>{value}</dd>
    </div>
  );
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-zinc-800">Alış fiyatı</span>
        <div className="relative">
          <input type="number" step="0.01" min={0} value={cost} onChange={(e) => setCost(Number(e.target.value))} className="tabular h-11 w-full rounded-lg border border-zinc-300 pl-3 pr-8 text-lg font-semibold focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400">₺</span>
        </div>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-zinc-800">Kural</span>
        <select value={ruleId} onChange={(e) => setRuleId(e.target.value)} className="h-9 w-full rounded-lg border border-zinc-300 bg-surface px-2.5 text-sm">
          {rules.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          <option value="default">Varsayılan (kural yoksa)</option>
        </select>
      </label>
      <dl className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 px-4 py-1 text-sm">
        {row("Kargo + ek masraf", `+ ${tl(Number(rule.shipping_cost) + Number(rule.extra_cost))}`)}
        {row("Toplam maliyet", tl(r.totalCost), "font-medium text-zinc-900")}
        {row(`Komisyon (%${rule.commission_rate})`, `− ${tl(r.commission)}`)}
        {r.listPrice > r.salePrice && row("Üstü çizili fiyat", tl(r.listPrice), "text-zinc-400 line-through")}
      </dl>
      <div>
        <div className="mb-2 text-xs font-medium text-zinc-500">Fiyatın kırılımı</div>
        <PriceBar cost={cost || 0} shipping={Number(rule.shipping_cost) + Number(rule.extra_cost)} commission={r.commission} profit={r.profit} />
      </div>
      <div className="rounded-lg bg-ink p-4 text-on-ink">
        <div className="text-xs text-zinc-400">Satış fiyatı</div>
        <div className="tabular text-3xl font-semibold tracking-tight">{tl(r.salePrice)}</div>
        <div className="mt-3 flex items-end justify-between border-t border-on-ink/10 pt-3">
          <span className="text-sm text-zinc-300">Net kâr</span>
          <span className={cx("tabular text-lg font-semibold", r.profit < 0 ? "text-red-400" : "text-emerald-400")}>{tl(r.profit)} <span className="text-sm font-normal text-zinc-400">%{r.margin}</span></span>
        </div>
      </div>
    </div>
  );
}
