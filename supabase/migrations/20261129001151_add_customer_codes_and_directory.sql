create sequence if not exists public.customer_code_seq start 1;
create table if not exists public.customer_directory (
 id bigint generated always as identity primary key,
 customer_code text not null unique default ('CLI-' || lpad(nextval('public.customer_code_seq')::text,6,'0')),
 phone_normalized text not null unique,
 phone text not null,
 full_name text,
 email text,
 city text,
 first_order_at timestamptz not null default now(),
 last_order_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint customer_directory_phone_normalized_check check (phone_normalized ~ '^[0-9]{6,20}$')
);
alter table public.customer_directory enable row level security;
revoke all on public.customer_directory from anon;
grant select on public.customer_directory to authenticated;
drop policy if exists "Admins read customer directory" on public.customer_directory;
create policy "Admins read customer directory" on public.customer_directory for select to authenticated using (public.is_admin());
create index if not exists customer_directory_name_idx on public.customer_directory (lower(full_name));
create index if not exists customer_directory_last_order_idx on public.customer_directory (last_order_at desc);
create or replace function public.sync_customer_directory_from_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_phone text;
begin
 v_phone := regexp_replace(coalesce(new.phone,''), '[^0-9]', '', 'g');
 if length(v_phone) < 6 or length(v_phone) > 20 then return new; end if;
 insert into public.customer_directory (phone_normalized, phone, full_name, email, city, first_order_at, last_order_at)
 values (v_phone, new.phone, new.customer_name, new.email, new.city, new.created_at, new.created_at)
 on conflict (phone_normalized) do update set
  phone = excluded.phone,
  full_name = coalesce(nullif(excluded.full_name,''), public.customer_directory.full_name),
  email = coalesce(nullif(excluded.email,''), public.customer_directory.email),
  city = coalesce(nullif(excluded.city,''), public.customer_directory.city),
  first_order_at = least(public.customer_directory.first_order_at, excluded.first_order_at),
  last_order_at = greatest(public.customer_directory.last_order_at, excluded.last_order_at),
  updated_at = now();
 return new;
end;
$$;
revoke all on function public.sync_customer_directory_from_order() from public, anon, authenticated;
drop trigger if exists sync_customer_directory_after_order on public.orders;
create trigger sync_customer_directory_after_order after insert on public.orders for each row execute function public.sync_customer_directory_from_order();
insert into public.customer_directory (phone_normalized, phone, full_name, email, city, first_order_at, last_order_at)
select normalized_phone, phone, customer_name, email, city, first_order_at, last_order_at
from (
 select distinct on (normalized_phone)
  regexp_replace(coalesce(phone,''), '[^0-9]', '', 'g') as normalized_phone,
  phone, customer_name, email, city,
  min(created_at) over (partition by regexp_replace(coalesce(phone,''), '[^0-9]', '', 'g')) as first_order_at,
  max(created_at) over (partition by regexp_replace(coalesce(phone,''), '[^0-9]', '', 'g')) as last_order_at,
  created_at
 from public.orders
 where length(regexp_replace(coalesce(phone,''), '[^0-9]', '', 'g')) between 6 and 20
 order by normalized_phone, created_at desc
) latest
on conflict (phone_normalized) do update set
 phone=excluded.phone,
 full_name=coalesce(nullif(excluded.full_name,''),public.customer_directory.full_name),
 email=coalesce(nullif(excluded.email,''),public.customer_directory.email),
 city=coalesce(nullif(excluded.city,''),public.customer_directory.city),
 first_order_at=least(public.customer_directory.first_order_at,excluded.first_order_at),
 last_order_at=greatest(public.customer_directory.last_order_at,excluded.last_order_at),
 updated_at=now();