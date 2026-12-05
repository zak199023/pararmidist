-- Privacy-preserving product search popularity.
-- Store only product IDs and timestamps; never store raw search text or customer identity.
begin;

create table public.product_search_events (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index product_search_events_created_at_idx on public.product_search_events(created_at desc);
create index product_search_events_product_created_at_idx on public.product_search_events(product_id, created_at desc);

alter table public.product_search_events enable row level security;

create policy product_search_events_anon_insert
on public.product_search_events for insert to anon
with check (exists (
  select 1 from public.products p
  where p.id = product_id and p.published = true
));

create policy product_search_events_user_insert
on public.product_search_events for insert to authenticated
with check (exists (
  select 1 from public.products p
  where p.id = product_id and p.published = true
));

grant insert on public.product_search_events to anon, authenticated;
grant usage, select on sequence public.product_search_events_id_seq to anon, authenticated;

create or replace function public.get_most_searched_products(p_limit integer default 8)
returns table(product_id uuid, search_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select e.product_id, count(*)::bigint as search_count
  from public.product_search_events e
  join public.products p on p.id = e.product_id
  where p.published = true
    and e.created_at >= now() - interval '30 days'
  group by e.product_id
  order by count(*) desc, max(e.created_at) desc
  limit greatest(1, least(coalesce(p_limit, 8), 12));
$$;

revoke all on function public.get_most_searched_products(integer) from public;
grant execute on function public.get_most_searched_products(integer) to anon, authenticated;

comment on table public.product_search_events is
  'Statistiques anonymisées de produits affichés après recherche ; aucun terme de recherche ni identifiant client n''est stocké.';

commit;
