import type { Marketplace, PricingRule, Product } from "./types";

export const DEFAULT_RULE: PricingRule = {
  id: "default",
  name: "Varsayılan",
  marketplace: null,
  supplier_id: null,
  category_contains: null,
  min_cost: null,
  max_cost: null,
  commission_rate: 20,
  markup_rate: 25,
  shipping_cost: 0,
  extra_cost: 0,
  min_profit: 0,
  list_price_markup: 0,
  rounding: "0.90",
  stock_buffer: 0,
  min_stock: 1,
  priority: -1,
  active: true,
};

type ProductLike = Pick<Product, "cost_price" | "supplier_id" | "category_name" | "stock">;

/** Ürün ve pazaryeri için geçerli en yüksek öncelikli kuralı bulur. */
export function pickRule(
  rules: PricingRule[],
  product: ProductLike,
  marketplace: Marketplace,
): PricingRule {
  const cost = Number(product.cost_price);
  const category = (product.category_name ?? "").toLocaleLowerCase("tr");
  const matches = rules.filter((r) => {
    if (!r.active) return false;
    if (r.marketplace && r.marketplace !== marketplace) return false;
    if (r.supplier_id && r.supplier_id !== product.supplier_id) return false;
    if (r.category_contains && !category.includes(r.category_contains.toLocaleLowerCase("tr")))
      return false;
    if (r.min_cost != null && cost < Number(r.min_cost)) return false;
    if (r.max_cost != null && cost > Number(r.max_cost)) return false;
    return true;
  });
  matches.sort((a, b) => b.priority - a.priority);
  return matches[0] ?? DEFAULT_RULE;
}

function applyRounding(value: number, rounding: PricingRule["rounding"]) {
  switch (rounding) {
    case "integer":
      return Math.ceil(value);
    case "0.90":
      return Math.floor(value) + 0.9 >= value ? Math.floor(value) + 0.9 : Math.floor(value) + 1.9;
    case "0.99":
      return Math.floor(value) + 0.99 >= value ? Math.floor(value) + 0.99 : Math.floor(value) + 1.99;
    default:
      return Math.round(value * 100) / 100;
  }
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export type PriceResult = {
  salePrice: number;
  listPrice: number;
  commission: number;
  totalCost: number;
  profit: number;
  margin: number; // satış fiyatına göre %
  rule: PricingRule;
};

/**
 * Satış fiyatı = (maliyet + kargo + ek masraf) × (1 + kâr%) ÷ (1 − komisyon%)
 * Minimum kâr tutarı tutmuyorsa fiyat yükseltilir. Yuvarlama yukarı doğrudur.
 */
export function calculatePrice(cost: number, rule: PricingRule): PriceResult {
  const commissionRate = Number(rule.commission_rate) / 100;
  const baseCost = Number(cost) + Number(rule.shipping_cost) + Number(rule.extra_cost);
  let sale = (baseCost * (1 + Number(rule.markup_rate) / 100)) / (1 - commissionRate);

  const profitAt = (price: number) => price * (1 - commissionRate) - baseCost;
  if (profitAt(sale) < Number(rule.min_profit)) {
    sale = (baseCost + Number(rule.min_profit)) / (1 - commissionRate);
  }
  sale = r2(applyRounding(sale, rule.rounding));
  const listPrice = r2(
    Math.max(sale, applyRounding(sale * (1 + Number(rule.list_price_markup) / 100), rule.rounding)),
  );
  const commission = r2(sale * commissionRate);
  const profit = r2(profitAt(sale));
  return {
    salePrice: sale,
    listPrice,
    commission,
    totalCost: r2(baseCost),
    profit,
    margin: sale > 0 ? r2((profit / sale) * 100) : 0,
    rule,
  };
}

/** Pazaryerine gönderilecek stok: tampon düşülür, eşik altındaysa 0. */
export function calculateStock(supplierStock: number, rule: PricingRule, isActive = true) {
  if (!isActive) return 0;
  const stock = Math.max(0, Math.floor(supplierStock) - Number(rule.stock_buffer));
  return stock < Number(rule.min_stock) ? 0 : Math.min(stock, 20000);
}

/** Minimum kârı koruyan en düşük satış fiyatı (rekabet için taban). */
export function minimumPrice(cost: number, rule: PricingRule) {
  const commissionRate = Number(rule.commission_rate) / 100;
  const baseCost = Number(cost) + Number(rule.shipping_cost) + Number(rule.extra_cost);
  return Math.ceil(((baseCost + Number(rule.min_profit)) / (1 - commissionRate)) * 100) / 100;
}
