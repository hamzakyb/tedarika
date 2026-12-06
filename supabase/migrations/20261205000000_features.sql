-- Dropship paneli — ek özellikler:
-- varyantlar, stok koruması, çoklu tedarikçi, rekabetçi fiyat, raporlar/hakediş,
-- iadeler, müşteri soruları, yapay zekâ içeriği, ekip hesapları, arka plan işleri, bildirimler.

-- ---------------------------------------------------------------------------
-- Yeni pazaryerleri
-- ---------------------------------------------------------------------------
alter table public.marketplace_accounts drop constraint if exists marketplace_accounts_marketplace_check;
alter table public.marketplace_accounts add constraint marketplace_accounts_marketplace_check
  check (marketplace in ('trendyol', 'hepsiburada', 'n11', 'ciceksepeti', 'amazon'));
alter table public.pricing_rules drop constraint if exists pricing_rules_marketplace_check;
alter table public.pricing_rules add constraint pricing_rules_marketplace_check
  check (marketplace in ('trendyol', 'hepsiburada', 'n11', 'ciceksepeti', 'amazon'));

-- ---------------------------------------------------------------------------
-- Ürün: yapay zekâ ile iyileştirilmiş içerik
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists optimized_title text,
  add column if not exists optimized_description text,
  add column if not exists use_optimized boolean not null default false;

-- ---------------------------------------------------------------------------
-- İlan: rekabet (buybox) bilgisi ve otomatik fiyat
-- ---------------------------------------------------------------------------
alter table public.listings
  add column if not exists buybox_price numeric(12,2),
  add column if not exists buybox_order integer,
  add column if not exists buybox_multiple boolean,
  add column if not exists buybox_checked_at timestamptz,
  add column if not exists auto_price numeric(12,2);

-- ---------------------------------------------------------------------------
-- Kullanıcı (çalışma alanı) ayarları
-- ---------------------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  low_stock_threshold integer not null default 3,
  auto_push_after_import boolean not null default true,
  auto_best_offer boolean not null default true,
  buybox_auto boolean not null default false,
  buybox_step numeric(10,2) not null default 0.5,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Uygulama içi bildirimler
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,              -- stock | order | return | question | job | price
  title text not null,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- İadeler (Trendyol claims)
-- ---------------------------------------------------------------------------
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.marketplace_accounts(id) on delete cascade,
  marketplace text not null,
  claim_id text not null,
  order_number text,
  order_id uuid references public.orders(id) on delete set null,
  claim_date timestamptz,
  marketplace_status text,
  reason text,
  customer_note text,
  items jsonb not null default '[]'::jsonb,   -- [{claimItemId, barcode, title, quantity, price, status, reason}]
  total_amount numeric(12,2),
  cargo_tracking_number text,
  supplier_status text not null default 'pending' check (supplier_status in (
    'pending', 'requested', 'shipped_back', 'refunded', 'closed'
  )),
  notes text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, claim_id)
);
create index returns_user_idx on public.returns(user_id, claim_date desc);

-- ---------------------------------------------------------------------------
-- Müşteri soruları
-- ---------------------------------------------------------------------------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.marketplace_accounts(id) on delete cascade,
  marketplace text not null,
  question_id text not null,
  product_name text,
  product_main_id text,
  product_id uuid references public.products(id) on delete set null,
  image_url text,
  web_url text,
  customer_name text,
  text text not null,
  status text not null,              -- WAITING_FOR_ANSWER | ANSWERED | REJECTED | REPORTED
  asked_at timestamptz,
  answer_text text,
  answered_at timestamptz,
  ai_suggestion text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, question_id)
);
create index questions_user_idx on public.questions(user_id, asked_at desc);

-- ---------------------------------------------------------------------------
-- Hakediş / cari hesap hareketleri (Trendyol finance)
-- ---------------------------------------------------------------------------
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.marketplace_accounts(id) on delete cascade,
  transaction_id text not null,
  transaction_type text not null,
  transaction_date timestamptz,
  order_number text,
  barcode text,
  commission_rate numeric(6,2),
  commission_amount numeric(12,2),
  seller_revenue numeric(12,2),
  debt numeric(12,2),
  credit numeric(12,2),
  payment_date timestamptz,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (account_id, transaction_id, transaction_type)
);
create index settlements_order_idx on public.settlements(user_id, order_number);

-- ---------------------------------------------------------------------------
-- Arka plan işleri (kuyruk)
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  progress integer not null default 0,
  total integer,
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  run_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_error text,
  result jsonb,
  created_at timestamptz not null default now()
);
create index jobs_queue_idx on public.jobs(status, run_at);
create index jobs_user_idx on public.jobs(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Ekip: çalışma alanı sahibine bağlı üyeler ve roller
-- owner > admin > operator > viewer
-- ---------------------------------------------------------------------------
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  member_id uuid references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'operator' check (role in ('admin', 'operator', 'viewer')),
  status text not null default 'invited' check (status in ('invited', 'active', 'disabled')),
  created_at timestamptz not null default now(),
  unique (owner_id, email)
);
create index team_members_member_idx on public.team_members(member_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,   -- çalışma alanı sahibi
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_user_idx on public.audit_logs(user_id, created_at desc);

-- Erişim yardımcıları: sahibi veya aktif üye mi, rolü yeterli mi?
create or replace function public.workspace_role(owner uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) = owner then 'owner'
    else (
      select tm.role from public.team_members tm
      where tm.owner_id = owner and tm.member_id = (select auth.uid()) and tm.status = 'active'
      limit 1
    )
  end;
$$;

create or replace function public.can_read(owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.workspace_role(owner) is not null;
$$;

create or replace function public.can_write(owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.workspace_role(owner) in ('owner', 'admin', 'operator');
$$;

-- ---------------------------------------------------------------------------
-- RLS: eski "sadece sahip" kurallarını ekip kurallarıyla değiştir
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'suppliers', 'products', 'marketplace_accounts', 'pricing_rules', 'category_mappings',
    'listings', 'orders', 'order_items', 'sync_logs',
    'notifications', 'returns', 'questions', 'settlements', 'jobs'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s_owner_all" on public.%1$I', t);
    execute format('create policy "%1$s_read" on public.%1$I for select to authenticated using (public.can_read(user_id))', t);
    execute format('create policy "%1$s_insert" on public.%1$I for insert to authenticated with check (public.can_write(user_id))', t);
    execute format('create policy "%1$s_update" on public.%1$I for update to authenticated using (public.can_write(user_id)) with check (public.can_write(user_id))', t);
    execute format('create policy "%1$s_delete" on public.%1$I for delete to authenticated using (public.can_write(user_id))', t);
  end loop;
end $$;

alter table public.user_settings enable row level security;
create policy "user_settings_read" on public.user_settings for select to authenticated using (public.can_read(user_id));
create policy "user_settings_write" on public.user_settings for all to authenticated
  using (public.workspace_role(user_id) in ('owner', 'admin'))
  with check (public.workspace_role(user_id) in ('owner', 'admin'));

alter table public.team_members enable row level security;
create policy "team_read" on public.team_members for select to authenticated
  using (public.can_read(owner_id) or member_id = (select auth.uid()));
create policy "team_manage" on public.team_members for all to authenticated
  using (public.workspace_role(owner_id) in ('owner', 'admin'))
  with check (public.workspace_role(owner_id) in ('owner', 'admin'));

alter table public.audit_logs enable row level security;
create policy "audit_read" on public.audit_logs for select to authenticated using (public.workspace_role(user_id) in ('owner', 'admin'));
create policy "audit_insert" on public.audit_logs for insert to authenticated with check (public.can_read(user_id));

create trigger returns_updated_at before update on public.returns
  for each row execute function public.set_updated_at();
create trigger questions_updated_at before update on public.questions
  for each row execute function public.set_updated_at();
