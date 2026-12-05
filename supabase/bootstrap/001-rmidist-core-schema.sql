-- Rmi-Dist initial schema bootstrap
-- Prepared from the supplied public-schema dump and the current V8 PRO application.
-- Intended ONLY for the verified empty target project. Review before execution.
-- No stock triggers/functions are installed. Historical stock columns/tables are intentionally
-- not part of the live sales workflow. This script does not import business data or Auth users.

begin;

do $guard$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
  ) then
    raise exception 'Bootstrap stopped: public schema is not empty. Do not run this script on an initialized database.';
  end if;
end
$guard$;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint categories_name_not_blank check (length(btrim(name)) > 0)
);

create table public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint subcategories_category_name_key unique(category_id, name),
  constraint subcategories_id_category_id_key unique(id, category_id),
  constraint subcategories_name_not_blank check (length(btrim(name)) > 0)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text,
  name text not null,
  brand text,
  category text not null,
  description text,
  price numeric(12,2) not null,
  promo_price numeric(12,2),
  stock integer not null default 0, -- legacy field only; checkout never reads or changes it
  image_url text,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  competitor_average_price numeric(12,2),
  competitor_price_count integer not null default 0,
  competitor_sources text,
  source_url text,
  price_formula text,
  price_checked_at timestamptz,
  category_id uuid not null references public.categories(id) on delete restrict,
  subcategory_id uuid,
  is_featured boolean not null default false,
  featured_sort integer not null default 0,
  competitor_reference_price numeric(12,2),
  price_mode text not null default 'manual',
  lacdp_verified boolean not null default false,
  lacdp_verified_at timestamptz,
  constraint products_subcategory_category_fkey
    foreign key (subcategory_id, category_id)
    references public.subcategories(id, category_id) on delete restrict,
  constraint products_price_positive check (price > 0),
  constraint products_promo_price_valid check (promo_price is null or (promo_price > 0 and promo_price < price)),
  constraint products_stock_check check (stock >= 0),
  constraint products_price_mode_check check (price_mode in ('manual','automatic')),
  constraint products_competitor_average_price_nonnegative check (competitor_average_price is null or competitor_average_price >= 0)
);

create unique index products_sku_normalized_uidx
  on public.products(lower(btrim(sku)))
  where sku is not null and btrim(sku) <> '';
create index products_category_id_idx on public.products(category_id);
create index products_subcategory_id_idx on public.products(subcategory_id);
create index products_featured_sort_idx on public.products(is_featured, featured_sort) where published = true;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  email text,
  city text not null,
  address text not null,
  notes text,
  items jsonb not null,
  subtotal numeric(12,2) not null,
  shipping_fee numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  payment_method text not null default 'cash_on_delivery',
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  order_number text,
  user_id uuid references auth.users(id) on delete set null,
  payment_status text not null default 'unpaid',
  payment_reference text,
  paid_at timestamptz,
  subtotal_before_discount numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  customer_zone text,
  zone_code text,
  invoice_number text,
  invoiced_at timestamptz,
  discount_rate numeric(5,2) not null default 0,
  terms_accepted boolean not null default false,
  terms_accepted_at timestamptz,
  constraint orders_items_array check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 40),
  constraint orders_amounts_reconcile check (subtotal_before_discount = subtotal + discount_amount and total = subtotal + shipping_fee),
  constraint orders_nonnegative_amounts check (subtotal >= 0 and subtotal_before_discount >= 0 and discount_amount >= 0 and shipping_fee >= 0 and total >= 0),
  constraint orders_payment_method_allowed check (payment_method = 'cash_on_delivery'),
  constraint orders_payment_status_check check (payment_status in ('unpaid','pending','authorized','paid','failed','cancelled','refunded')),
  constraint orders_status_check check (status in ('pending','confirmed','preparing','shipped','delivered','cancelled')),
  constraint orders_customer_name_length check (char_length(btrim(customer_name)) between 2 and 120),
  constraint orders_phone_length check (char_length(btrim(phone)) between 6 and 30),
  constraint orders_phone_format check (phone ~ '^[+0-9 ()-]+$'),
  constraint orders_city_length check (char_length(btrim(city)) between 2 and 100),
  constraint orders_address_length check (char_length(btrim(address)) between 5 and 500),
  constraint orders_email_length check (email is null or char_length(email) <= 254),
  constraint orders_email_format check (email is null or email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  constraint orders_notes_length check (notes is null or char_length(notes) <= 1000)
);
create unique index orders_order_number_unique on public.orders(order_number) where order_number is not null;
create unique index orders_invoice_number_unique on public.orders(invoice_number) where invoice_number is not null;
create index orders_created_at_desc_idx on public.orders(created_at desc);
create index orders_phone_idx on public.orders(phone);
create index orders_user_id_created_at_idx on public.orders(user_id, created_at desc);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table public.promotion_settings (
  id bigint primary key default 1 check (id = 1),
  created_at timestamptz not null default now(),
  active boolean not null default false,
  discount_rate numeric(5,2) not null default 5 check (discount_rate between 0 and 90),
  starts_at timestamptz,
  ends_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint promotion_dates_order check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint promotion_end_requires_start check (ends_at is null or starts_at is not null)
);
insert into public.promotion_settings(id, active, discount_rate) values (1, false, 5);

create table public.shipping_rates (
  city text primary key,
  shipping_fee numeric(10,2) not null check (shipping_fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint casablanca_free check (lower(btrim(city)) <> 'casablanca' or shipping_fee = 0)
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text,
  website_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brands_name_not_blank check (length(btrim(name)) > 0)
);
create unique index brands_name_ci_uidx on public.brands(lower(btrim(name)));

create table public.advertisements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  image_url text,
  link_url text,
  button_label text,
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint advertisements_title_check check (char_length(btrim(title)) between 2 and 120),
  constraint advertisements_image_url_check check (image_url is null or image_url ~* '^https?://'),
  constraint advertisements_link_url_check check (link_url is null or link_url ~* '^https?://'),
  constraint advertisements_schedule_check check (ends_at is null or (starts_at is not null and ends_at > starts_at))
);
create index advertisements_active_schedule_idx on public.advertisements(is_active, sort_order, starts_at, ends_at);

create sequence public.customer_code_seq start 1;
create table public.customer_directory (
  id bigint generated always as identity primary key,
  customer_code text not null unique,
  phone_normalized text not null unique check (phone_normalized ~ '^[0-9]{6,20}$'),
  phone text not null,
  full_name text,
  email text,
  city text,
  first_order_at timestamptz not null default now(),
  last_order_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  customer_zone text,
  zone_code text
);
create index customer_directory_last_order_idx on public.customer_directory(last_order_at desc);
create index customer_directory_name_idx on public.customer_directory(lower(full_name));

-- Stock and after-sales history retained for audit/migration only.
-- Deliberately no triggers: inserting a historical movement never changes products.stock.
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  movement_type text not null check (movement_type in ('sale','return','exchange_in','exchange_out','loss','adjustment','cancellation')),
  quantity_change integer not null check (quantity_change <> 0),
  reason text,
  unit_cost numeric check (unit_cost is null or unit_cost >= 0),
  reference_key text not null unique,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index stock_movements_created_at_desc_idx on public.stock_movements(created_at desc);
create index stock_movements_order_id_idx on public.stock_movements(order_id);
create index stock_movements_product_created_at_idx on public.stock_movements(product_id, created_at desc);

create table public.stock_losses (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  reason text not null check (reason in ('casse','expire','endommage','perdu','inutilisable')),
  unit_cost numeric not null default 0 check (unit_cost >= 0),
  loss_value numeric generated always as (quantity::numeric * unit_cost) stored,
  notes text,
  idempotency_key text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index stock_losses_product_created_at_idx on public.stock_losses(product_id, created_at desc);

create table public.order_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  reason text not null,
  idempotency_key text not null unique,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.product_exchanges (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  returned_product_id uuid not null references public.products(id) on delete restrict,
  replacement_product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  idempotency_key text not null unique,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint product_exchanges_distinct_products check (returned_product_id <> replacement_product_id)
);
create index order_returns_order_id_idx on public.order_returns(order_id);
create index product_exchanges_order_id_idx on public.product_exchanges(order_id);

create or replace function public.normalize_customer_phone(p_phone text)
returns text language plpgsql immutable set search_path = ''
as $$
declare v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
  if v_digits like '00212%' and length(v_digits)=14 then return '0' || substr(v_digits,6); end if;
  if v_digits like '212%' and length(v_digits)=12 then return '0' || substr(v_digits,4); end if;
  if length(v_digits)=9 and left(v_digits,1) in ('5','6','7') then return '0' || v_digits; end if;
  return v_digits;
end;
$$;

create or replace function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;
revoke all on function private.is_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

create or replace function public.is_admin()
returns boolean
language sql stable
set search_path = ''
as $$ select private.is_admin(); $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.block_main_category_deletion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'Suppression bloquee : desactivez la categorie principale pour la masquer.'
    using errcode = 'restrict_violation';
end;
$$;
create trigger categories_block_main_delete
before delete on public.categories
for each row execute function public.block_main_category_deletion();

create or replace function public.block_used_subcategory_deletion()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.products p where p.subcategory_id = old.id) then
    raise exception 'Suppression bloquee : cette sous-categorie est encore utilisee par des produits.'
      using errcode = 'restrict_violation';
  end if;
  return old;
end;
$$;
revoke all on function public.block_used_subcategory_deletion() from public;
create trigger subcategories_block_used_delete
before delete on public.subcategories
for each row execute function public.block_used_subcategory_deletion();

create or replace function public.sync_customer_directory_from_order()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_phone text; v_zone_code text;
begin
  v_phone := public.normalize_customer_phone(new.phone);
  if length(v_phone) < 6 or length(v_phone) > 20 then return new; end if;
  v_zone_code := coalesce(nullif(upper(btrim(new.zone_code)), ''), 'EXT');
  insert into public.customer_directory
    (customer_code, phone_normalized, phone, full_name, email, city, customer_zone, zone_code,
     first_order_at, last_order_at, updated_at)
  values
    (v_zone_code || '-' || lpad(nextval('public.customer_code_seq')::text, 6, '0'),
     v_phone, new.phone, new.customer_name, new.email, new.city, new.customer_zone, v_zone_code,
     new.created_at, new.created_at, now())
  on conflict (phone_normalized) do update set
    phone = excluded.phone,
    full_name = coalesce(nullif(excluded.full_name,''), public.customer_directory.full_name),
    email = coalesce(nullif(excluded.email,''), public.customer_directory.email),
    city = coalesce(nullif(excluded.city,''), public.customer_directory.city),
    customer_zone = coalesce(excluded.customer_zone, public.customer_directory.customer_zone),
    zone_code = case when excluded.zone_code <> 'EXT' then excluded.zone_code else public.customer_directory.zone_code end,
    first_order_at = least(public.customer_directory.first_order_at, excluded.first_order_at),
    last_order_at = greatest(public.customer_directory.last_order_at, excluded.last_order_at),
    updated_at = now();
  return new;
end;
$$;
revoke all on function public.sync_customer_directory_from_order() from public;
create trigger sync_customer_directory_after_order
after insert on public.orders for each row
execute function public.sync_customer_directory_from_order();

create or replace view public.customers with (security_invoker = true) as
select max(o.customer_name) as full_name, o.phone, max(o.email) as email,
       max(o.city) as city, count(*)::integer as order_count,
       coalesce(sum(o.total) filter (where o.status='delivered' or o.payment_status='paid'),0) as total_spent,
       max(o.created_at) as last_order_at, max(o.customer_zone) as customer_zone,
       max(o.zone_code) as zone_code, max(cd.customer_code) as customer_code
from public.orders o
left join public.customer_directory cd
  on cd.phone_normalized = public.normalize_customer_phone(o.phone)
group by o.phone;

-- RLS on every exposed public table.
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.profiles enable row level security;
alter table public.promotion_settings enable row level security;
alter table public.shipping_rates enable row level security;
alter table public.brands enable row level security;
alter table public.advertisements enable row level security;
alter table public.customer_directory enable row level security;
alter table public.stock_movements enable row level security;
alter table public.stock_losses enable row level security;
alter table public.order_returns enable row level security;
alter table public.product_exchanges enable row level security;

create policy categories_public_read on public.categories for select to anon, authenticated using (true);
create policy categories_admin_insert on public.categories for insert to authenticated with check ((select public.is_admin()));
create policy categories_admin_update on public.categories for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- No DELETE policy for categories: trigger also blocks direct privileged deletion.

create policy subcategories_public_read on public.subcategories for select to anon, authenticated using (true);
create policy subcategories_admin_insert on public.subcategories for insert to authenticated with check ((select public.is_admin()));
create policy subcategories_admin_update on public.subcategories for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy subcategories_admin_delete on public.subcategories for delete to authenticated using ((select public.is_admin()));

create policy products_public_read on public.products for select to anon using (published = true);
create policy products_authenticated_read on public.products for select to authenticated using (published = true or (select public.is_admin()));
create policy products_admin_insert on public.products for insert to authenticated with check ((select public.is_admin()));
create policy products_admin_update on public.products for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy products_admin_delete on public.products for delete to authenticated using ((select public.is_admin()));

create policy orders_read_own_or_admin on public.orders for select to authenticated
using ((select public.is_admin()) or (select auth.uid()) = user_id);
create policy orders_admin_update on public.orders for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
-- No anon/authenticated INSERT policy: orders are created only by the server-side Edge Function.

create policy profiles_read_own_or_admin on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_admin_insert on public.profiles for insert to authenticated
with check ((select public.is_admin()));
create policy profiles_admin_update on public.profiles for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy promotion_public_read on public.promotion_settings for select to anon, authenticated using (true);
create policy promotion_admin_insert on public.promotion_settings for insert to authenticated with check ((select public.is_admin()));
create policy promotion_admin_update on public.promotion_settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy shipping_public_read on public.shipping_rates for select to anon, authenticated using (is_active = true);
create policy shipping_admin_insert on public.shipping_rates for insert to authenticated with check ((select public.is_admin()));
create policy shipping_admin_update on public.shipping_rates for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy shipping_admin_delete on public.shipping_rates for delete to authenticated using ((select public.is_admin()));

create policy brands_public_read on public.brands for select to anon, authenticated
using (is_active = true or (select public.is_admin()));
create policy brands_admin_insert on public.brands for insert to authenticated with check ((select public.is_admin()));
create policy brands_admin_update on public.brands for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy brands_admin_delete on public.brands for delete to authenticated using ((select public.is_admin()));

create policy advertisements_public_read on public.advertisements for select to anon, authenticated
using ((is_active = true and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
       or (select public.is_admin()));
create policy advertisements_admin_insert on public.advertisements for insert to authenticated with check ((select public.is_admin()));
create policy advertisements_admin_update on public.advertisements for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy advertisements_admin_delete on public.advertisements for delete to authenticated using ((select public.is_admin()));

create policy customer_directory_admin_read on public.customer_directory for select to authenticated
using ((select public.is_admin()));
create policy stock_movements_admin_read on public.stock_movements for select to authenticated using ((select public.is_admin()));
create policy stock_losses_admin_read on public.stock_losses for select to authenticated using ((select public.is_admin()));
create policy order_returns_admin_read on public.order_returns for select to authenticated using ((select public.is_admin()));
create policy product_exchanges_admin_read on public.product_exchanges for select to authenticated using ((select public.is_admin()));

grant select on public.categories, public.subcategories to anon, authenticated;
grant select on public.products to anon, authenticated;
grant select, update on public.orders to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.promotion_settings to anon, authenticated;
grant select, insert, update, delete on public.shipping_rates to authenticated;
grant select, insert, update, delete on public.brands to authenticated;
grant select, insert, update, delete on public.advertisements to authenticated;
grant select on public.customer_directory to authenticated;
grant select on public.stock_movements, public.stock_losses, public.order_returns, public.product_exchanges to authenticated;
grant select on public.customers to authenticated;
-- Explicit privileges for the trusted Edge Function service role.
grant select on public.products, public.promotion_settings, public.shipping_rates to service_role;
grant insert, select on public.orders to service_role;
grant usage, select on sequence public.customer_code_seq to service_role;

commit;

-- Important operational notes:
-- 1. Create/invite the administrator through Supabase Auth, then set profiles.role='admin'
--    for that verified auth.users.id using the SQL Editor.
-- 2. Set Edge Function secrets SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY only in Supabase.
-- 3. Deploy create-order only after schema and tests are complete.
-- 4. Import the data separately from a local backup; do not commit customer/order data to Git.
-- 5. Historical stock/returns/exchanges tables are retained for read-only admin audit. No stock movement triggers, stock checks, or stock deductions are installed here.
