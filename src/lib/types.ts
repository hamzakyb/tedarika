export type Marketplace = "trendyol" | "hepsiburada" | "n11" | "ciceksepeti" | "amazon";

export const MARKETPLACES: { id: Marketplace; label: string; beta?: boolean; soon?: boolean }[] = [
  { id: "trendyol", label: "Trendyol" },
  { id: "hepsiburada", label: "Hepsiburada", beta: true },
  { id: "n11", label: "n11", beta: true },
  { id: "ciceksepeti", label: "Çiçeksepeti", soon: true },
  { id: "amazon", label: "Amazon TR", soon: true },
];

export const marketplaceLabel = (m: string) =>
  MARKETPLACES.find((x) => x.id === m)?.label ?? m;

export type FieldMapping = {
  sku?: string;
  model_code?: string;
  barcode?: string;
  title?: string;
  description?: string;
  brand?: string;
  category?: string;
  price?: string;
  stock?: string;
  vat?: string;
  desi?: string;
  images?: string; // virgülle ayrılmış birden fazla alan olabilir
  color?: string; // varyant: renk
  size?: string; // varyant: beden / numara
};

export type Supplier = {
  id: string;
  user_id: string;
  name: string;
  feed_url: string;
  feed_format: "xml" | "json" | "csv";
  item_path: string | null;
  field_mapping: FieldMapping;
  contact_email: string | null;
  contact_phone: string | null;
  notes: string | null;
  active: boolean;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_message: string | null;
};

export type Product = {
  id: string;
  user_id: string;
  supplier_id: string;
  supplier_sku: string;
  model_code: string | null;
  barcode: string | null;
  title: string;
  description: string | null;
  brand: string | null;
  category_name: string | null;
  images: string[];
  cost_price: number;
  currency: string;
  stock: number;
  vat_rate: number;
  desi: number | null;
  is_active: boolean;
  updated_at: string;
  attributes?: { color?: string; size?: string } | null;
  optimized_title?: string | null;
  optimized_description?: string | null;
  use_optimized?: boolean;
};

export type MarketplaceAccount = {
  id: string;
  user_id: string;
  marketplace: Marketplace;
  name: string;
  seller_id: string;
  environment: "prod" | "stage";
  settings: AccountSettings;
  active: boolean;
  last_order_sync_at: string | null;
};

export type AccountSettings = {
  cargoProviders?: string[];
  deliveryDuration?: number;
  shipmentAddressId?: number;
  returningAddressId?: number;
};

export type AccountCredentials = {
  apiKey?: string;
  apiSecret?: string;
  username?: string; // Hepsiburada User-Agent / kullanıcı adı
};

export type PricingRule = {
  id: string;
  name: string;
  marketplace: Marketplace | null;
  supplier_id: string | null;
  category_contains: string | null;
  min_cost: number | null;
  max_cost: number | null;
  commission_rate: number;
  markup_rate: number;
  shipping_cost: number;
  extra_cost: number;
  min_profit: number;
  list_price_markup: number;
  rounding: "none" | "integer" | "0.90" | "0.99";
  stock_buffer: number;
  min_stock: number;
  priority: number;
  active: boolean;
};

export type CategoryMappingAttribute = {
  attributeId: number;
  /** Değer üründen alınır (varyant): feed'deki renk veya beden */
  fromProduct?: "color" | "size";
  allowCustom?: boolean;
  name?: string;
  attributeValueId?: number;
  valueName?: string;
  customAttributeValue?: string;
};

export type CategoryMapping = {
  id: string;
  account_id: string;
  source_category: string;
  marketplace_category_id: number;
  marketplace_category_name: string | null;
  default_brand_id: number | null;
  default_brand_name: string | null;
  attributes: CategoryMappingAttribute[];
};

export type ListingStatus =
  | "draft"
  | "needs_mapping"
  | "submitted"
  | "pending_approval"
  | "active"
  | "rejected"
  | "error"
  | "passive";

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  draft: "Taslak",
  needs_mapping: "Eşleştirme gerekli",
  submitted: "Gönderildi",
  pending_approval: "Onay bekliyor",
  active: "Satışta",
  rejected: "Reddedildi",
  error: "Hata",
  passive: "Pasif",
};

export type SupplierOrderStatus =
  | "pending"
  | "ordered"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "problem";

export const SUPPLIER_STATUS_LABEL: Record<SupplierOrderStatus, string> = {
  pending: "Tedarikçiye verilecek",
  ordered: "Tedarikçiye verildi",
  shipped: "Kargoda",
  delivered: "Teslim edildi",
  cancelled: "İptal",
  problem: "Sorunlu",
};

export const LOG_KIND_LABEL: Record<string, string> = {
  returns: "İade senkronu",
  questions: "Soru senkronu",
  settlements: "Hakediş senkronu",
  buybox: "Rakip fiyat",
  best_offer: "Tedarikçi seçimi",
  stock_guard: "Stok koruması",
  ai: "Yapay zekâ",
  import_csv: "Excel içe aktarma",
  supplier_import: "Feed içe aktarma",
  listing_create: "Ürün gönderme",
  stock_price: "Fiyat & stok",
  orders: "Sipariş senkronu",
  batch_check: "Batch kontrolü",
  approval_check: "Onay kontrolü",
};

export const MARKETPLACE_STATUS_LABEL: Record<string, string> = {
  Created: "Yeni",
  Picking: "Hazırlanıyor",
  Invoiced: "Faturalandı",
  Shipped: "Kargoda",
  Delivered: "Teslim edildi",
  Cancelled: "İptal",
  UnDelivered: "Teslim edilemedi",
  Returned: "İade",
  UnSupplied: "Tedarik edilemedi",
  AtCollectionPoint: "Teslim noktasında",
  Awaiting: "Bekliyor",
  Verified: "Onaylandı",
};

export type Role = "owner" | "admin" | "operator" | "viewer";
export const ROLE_LABEL: Record<Role, string> = {
  owner: "Sahip",
  admin: "Yönetici",
  operator: "Operatör",
  viewer: "Görüntüleyici",
};
export const ROLE_RANK: Record<Role, number> = { viewer: 0, operator: 1, admin: 2, owner: 3 };

export type UserSettings = {
  low_stock_threshold: number;
  auto_push_after_import: boolean;
  auto_best_offer: boolean;
  buybox_auto: boolean;
  buybox_step: number;
};
export const DEFAULT_SETTINGS: UserSettings = {
  low_stock_threshold: 3,
  auto_push_after_import: true,
  auto_best_offer: true,
  buybox_auto: false,
  buybox_step: 0.5,
};

export const RETURN_STATUS_LABEL: Record<string, string> = {
  pending: "İşlem bekliyor",
  requested: "Tedarikçiye iade bildirildi",
  shipped_back: "Tedarikçiye gönderildi",
  refunded: "Tedarikçi ücreti iade etti",
  closed: "Kapandı",
};

export const QUESTION_STATUS_LABEL: Record<string, string> = {
  WAITING_FOR_ANSWER: "Cevap bekliyor",
  ANSWERED: "Cevaplandı",
  REJECTED: "Cevap reddedildi",
  REPORTED: "Raporlandı",
};

export const JOB_KIND_LABEL: Record<string, string> = {
  supplier_import: "Feed içe aktarma",
  push_price_stock: "Fiyat & stok gönderimi",
  sync_orders: "Sipariş senkronu",
  sync_returns: "İade senkronu",
  sync_questions: "Soru senkronu",
  sync_settlements: "Hakediş senkronu",
  buybox_check: "Rakip fiyat kontrolü",
  ai_optimize: "Yapay zekâ ile içerik",
  sync_all: "Tam senkronizasyon",
};
