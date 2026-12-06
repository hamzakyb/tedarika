-- Dropshipping paneli - ilk şema
-- Her tablo user_id ile sahibine bağlıdır ve RLS ile yalnızca sahibi erişebilir.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Yardımcı: updated_at otomatik güncelleme
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tedarikçiler (XML / JSON / CSV ürün feed'i)
-- ---------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  feed_url text not null,
  feed_format text not null default 'xml' check (feed_format in ('xml', 'json', 'csv')),
  item_path text,                       -- ör. "Urunler.Urun" (boşsa otomatik bulunur)
  field_mapping jsonb not null default '{}'::jsonb,
  contact_email text,
  contact_phone text,
  notes text,
  active boolean not null default true,
  last_synced_at timestamptz,
  last_sync_status text,
  last_sync_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index suppliers_user_idx on public.suppliers(user_id);

-- ---------------------------------------------------------------------------
-- Ürünler (tedarikçiden gelen)
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  supplier_sku text not null,
  model_code text,
  barcode text,
  title text not null,
  description text,
  brand text,
  category_name text,
  images text[] not null default '{}',
  cost_price numeric(12,2) not null default 0,
  currency text not null default 'TRY',
  stock integer not null default 0,
  vat_rate integer not null default 20,
  desi numeric(8,2),
  attributes jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,     -- feed'den kalktıysa false
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, supplier_sku)
);
create index products_user_idx on public.products(user_id);
create index products_barcode_idx on public.products(user_id, barcode);
create index products_category_idx on public.products(user_id, category_name);

-- ---------------------------------------------------------------------------
-- Pazaryeri hesapları (Trendyol, Hepsiburada, n11)
-- credentials yalnızca sunucu tarafında okunur; arayüze gönderilmez.
-- ---------------------------------------------------------------------------
create table public.marketplace_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  marketplace text not null check (marketplace in ('trendyol', 'hepsiburada', 'n11')),
  name text not null,
  seller_id text not null,
  credentials jsonb not null default '{}'::jsonb,
  environment text not null default 'prod' check (environment in ('prod', 'stage')),
  settings jsonb not null default '{}'::jsonb,   -- ör. cargoProviders, deliveryDuration
  active boolean not null default true,
  last_order_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketplace_accounts_user_idx on public.marketplace_accounts(user_id);

-- ---------------------------------------------------------------------------
-- Fiyatlandırma kuralları
-- satış = (maliyet + kargo + ek masraf) * (1 + kâr%) / (1 - komisyon%)
-- ---------------------------------------------------------------------------
create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  marketplace text check (marketplace in ('trendyol', 'hepsiburada', 'n11')),  -- null = tümü
  supplier_id uuid references public.suppliers(id) on delete cascade,          -- null = tümü
  category_contains text,                                                      -- null = tümü
  min_cost numeric(12,2),
  max_cost numeric(12,2),
  commission_rate numeric(5,2) not null default 20,
  markup_rate numeric(6,2) not null default 25,
  shipping_cost numeric(10,2) not null default 0,
  extra_cost numeric(10,2) not null default 0,
  min_profit numeric(10,2) not null default 0,
  list_price_markup numeric(6,2) not null default 0,     -- üstü çizili fiyat farkı %
  rounding text not null default '0.90' check (rounding in ('none', 'integer', '0.90', '0.99')),
  stock_buffer integer not null default 0,               -- tedarikçi stoğundan düşülecek adet
  min_stock integer not null default 1,                  -- bunun altında stok 0 gönderilir
  priority integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pricing_rules_user_idx on public.pricing_rules(user_id);

-- ---------------------------------------------------------------------------
-- Kategori eşleştirme: tedarikçi kategorisi -> pazaryeri kategorisi
-- ---------------------------------------------------------------------------
create table public.category_mappings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.marketplace_accounts(id) on delete cascade,
  source_category text not null,
  marketplace_category_id bigint not null,
  marketplace_category_name text,
  default_brand_id bigint,
  default_brand_name text,
  attributes jsonb not null default '[]'::jsonb,   -- [{attributeId, attributeValueId?, customAttributeValue?, name}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, source_category)
);
create index category_mappings_user_idx on public.category_mappings(user_id);

-- ---------------------------------------------------------------------------
-- Listelemeler: bir ürünün bir pazaryeri hesabındaki durumu
-- ---------------------------------------------------------------------------
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  account_id uuid not null references public.marketplace_accounts(id) on delete cascade,
  marketplace text not null,
  barcode text not null,
  sale_price numeric(12,2),
  list_price numeric(12,2),
  stock integer,
  status text not null default 'draft' check (status in (
    'draft', 'needs_mapping', 'submitted', 'pending_approval', 'active',
    'rejected', 'error', 'passive'
  )),
  marketplace_product_id text,
  batch_request_id text,
  last_error text,
  price_locked boolean not null default false,   -- true ise otomatik fiyat güncellenmez
  last_pushed_price numeric(12,2),
  last_pushed_stock integer,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, account_id)
);
create index listings_user_idx on public.listings(user_id);
create index listings_account_status_idx on public.listings(account_id, status);
create index listings_barcode_idx on public.listings(account_id, barcode);

-- ---------------------------------------------------------------------------
-- Siparişler
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.marketplace_accounts(id) on delete cascade,
  marketplace text not null,
  marketplace_order_id text not null,      -- Trendyol: shipmentPackageId
  order_number text not null,
  marketplace_status text,
  customer_name text,
  customer_email text,
  shipping_address jsonb,
  total_amount numeric(12,2) not null default 0,
  total_cost numeric(12,2),
  estimated_profit numeric(12,2),
  currency text not null default 'TRY',
  order_date timestamptz,
  cargo_provider text,
  cargo_tracking_number text,
  cargo_tracking_link text,
  supplier_status text not null default 'pending' check (supplier_status in (
    'pending', 'ordered', 'shipped', 'delivered', 'cancelled', 'problem'
  )),
  supplier_order_ref text,
  notes text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, marketplace_order_id)
);
create index orders_user_idx on public.orders(user_id, order_date desc);
create index orders_supplier_status_idx on public.orders(user_id, supplier_status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  supplier_id uuid references public.suppliers(id) on delete set null,
  marketplace_line_id text,
  barcode text,
  sku text,
  title text,
  quantity integer not null default 1,
  unit_price numeric(12,2) not null default 0,
  unit_cost numeric(12,2),
  created_at timestamptz not null default now(),
  unique (order_id, marketplace_line_id)
);
create index order_items_order_idx on public.order_items(order_id);
create index order_items_user_idx on public.order_items(user_id);

-- ---------------------------------------------------------------------------
-- Senkronizasyon kayıtları
-- ---------------------------------------------------------------------------
create table public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,          -- supplier_import | listing_create | stock_price | orders | batch_check | approval_check
  status text not null check (status in ('success', 'partial', 'error')),
  message text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index sync_logs_user_idx on public.sync_logs(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at tetikleyicileri
-- ---------------------------------------------------------------------------
create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger marketplace_accounts_updated_at before update on public.marketplace_accounts
  for each row execute function public.set_updated_at();
create trigger pricing_rules_updated_at before update on public.pricing_rules
  for each row execute function public.set_updated_at();
create trigger category_mappings_updated_at before update on public.category_mappings
  for each row execute function public.set_updated_at();
create trigger listings_updated_at before update on public.listings
  for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: herkes yalnızca kendi kayıtlarını görür
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'suppliers', 'products', 'marketplace_accounts', 'pricing_rules',
    'category_mappings', 'listings', 'orders', 'order_items', 'sync_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s_owner_all" on public.%1$I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Pazaryeri API anahtarları tarayıcıdan (anon/authenticated rol) okunamasın:
-- tablo düzeyindeki select yetkisi kaldırılıp credentials hariç sütunlara verilir.
-- Sunucu tarafı anahtarları service role (SUPABASE_SECRET_KEY) ile okur.
revoke select on public.marketplace_accounts from anon, authenticated;
grant select (
  id, user_id, marketplace, name, seller_id, environment, settings, active,
  last_order_sync_at, created_at, updated_at
) on public.marketplace_accounts to authenticated;

-- ---------------------------------------------------------------------------
-- Kategori özet görünümü (RLS çağıranın yetkisiyle uygulanır)
-- ---------------------------------------------------------------------------
create view public.product_category_counts
with (security_invoker = true) as
select
  user_id,
  category_name,
  count(*)::int as product_count,
  count(*) filter (where stock > 0)::int as in_stock
from public.products
where is_active and category_name is not null
group by user_id, category_name;
