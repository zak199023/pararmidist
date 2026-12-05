-- Keep raw search events private; expose only aggregated product popularity.
begin;

create table if not exists public.product_search_popularity (
  product_id uuid primary key references public.products(id) on delete cascade,
  search_count bigint not null default 0 check (search_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.product_search_popularity enable row level security;

drop policy if exists product_search_popularity_public_read on public.product_search_popularity;
create policy product_search_popularity_public_read
on public.product_search_popularity for select to anon, authenticated
using (true);

revoke all on public.product_search_events from public, anon, authenticated;
grant insert on public.product_search_events to anon, authenticated;
grant usage, select on sequence public.product_search_events_id_seq to anon, authenticated;

revoke all on public.product_search_popularity from public, anon, authenticated;
grant select on public.product_search_popularity to anon, authenticated;

create or replace function private.increment_product_search_popularity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.product_search_popularity(product_id, search_count, updated_at)
  values (new.product_id, 1, now())
  on conflict (product_id) do update
    set search_count = public.product_search_popularity.search_count + 1,
        updated_at = now();
  return new;
end;
$$;
revoke all on function private.increment_product_search_popularity() from public, anon, authenticated;

drop trigger if exists product_search_event_increment on public.product_search_events;
create trigger product_search_event_increment
after insert on public.product_search_events
for each row execute function private.increment_product_search_popularity();

create or replace function public.get_most_searched_products(p_limit integer default 8)
returns table(product_id uuid, search_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select popularity.product_id, popularity.search_count
  from public.product_search_popularity popularity
  join public.products p on p.id = popularity.product_id
  where p.published = true
  order by popularity.search_count desc, popularity.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 8), 12));
$$;

revoke all on function public.get_most_searched_products(integer) from public;
grant execute on function public.get_most_searched_products(integer) to anon, authenticated;

commit;
