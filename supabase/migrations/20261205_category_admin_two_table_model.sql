-- Rmi-Dist V8 PRO — administration hierarchique categories / sous-categories
-- Migration additive pour le schema actuel a deux tables distinctes.
-- Ne cree pas categories.parent_id et ne supprime aucune donnee existante.

begin;

do $$
begin
  if to_regclass('public.categories') is null then
    raise exception 'Migration annulee : public.categories est introuvable.';
  end if;
  if to_regclass('public.subcategories') is null then
    raise exception 'Migration annulee : public.subcategories est introuvable.';
  end if;
  if to_regclass('public.products') is null then
    raise exception 'Migration annulee : public.products est introuvable.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='subcategories' and column_name='category_id'
  ) then
    raise exception 'Migration annulee : subcategories.category_id est introuvable.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='products' and column_name='category_id'
  ) then
    raise exception 'Migration annulee : products.category_id est introuvable.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='products' and column_name='subcategory_id'
  ) then
    raise exception 'Migration annulee : products.subcategory_id est introuvable.';
  end if;
end
$$;

alter table public.categories
  add column if not exists sort_order integer not null default 0,
  add column if not exists is_active boolean not null default true;

alter table public.subcategories
  add column if not exists sort_order integer not null default 0,
  add column if not exists is_active boolean not null default true;

-- Initialiser un ordre stable une seule fois pour les lignes historiques.
with ranked as (
  select id, row_number() over (order by created_at, name, id) as rn
  from public.categories
)
update public.categories c
set sort_order = ranked.rn * 10
from ranked
where c.id = ranked.id and c.sort_order = 0;

with ranked as (
  select id, row_number() over (partition by category_id order by created_at, name, id) as rn
  from public.subcategories
)
update public.subcategories s
set sort_order = ranked.rn * 10
from ranked
where s.id = ranked.id and s.sort_order = 0;

create index if not exists categories_sort_order_idx
  on public.categories(sort_order, name);
create index if not exists subcategories_parent_sort_order_idx
  on public.subcategories(category_id, sort_order, name);

-- Une categorie principale ne peut jamais etre supprimee, meme si elle est vide.
-- L'administrateur peut la desactiver pour la masquer sans perdre les donnees.
drop policy if exists "Admins can delete categories" on public.categories;

create or replace function public.block_main_category_deletion()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception
    'Suppression bloquee : les categories principales ne peuvent pas etre supprimees. Desactivez la categorie pour la masquer.'
    using errcode = 'restrict_violation';
end;
$$;

drop trigger if exists categories_block_main_delete on public.categories;
create trigger categories_block_main_delete
before delete on public.categories
for each row execute function public.block_main_category_deletion();

-- Garder l'ancien libelle products.category synchronise lorsqu'une categorie est renommee.
create or replace function public.sync_products_after_category_rename()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.name is distinct from old.name then
    update public.products
    set category = new.name
    where category_id = new.id
      and category is distinct from new.name;
  end if;
  return new;
end;
$$;

drop trigger if exists categories_sync_product_legacy_name on public.categories;
create trigger categories_sync_product_legacy_name
after update of name on public.categories
for each row execute function public.sync_products_after_category_rename();

comment on column public.categories.sort_order is
  'Ordre d''affichage gere depuis l''administration Rmi-Dist.';
comment on column public.categories.is_active is
  'false masque la categorie dans la boutique sans supprimer ses donnees.';
comment on column public.subcategories.sort_order is
  'Ordre d''affichage au sein de la categorie principale.';
comment on column public.subcategories.is_active is
  'false masque la sous-categorie dans la boutique sans supprimer ses donnees.';

commit;

-- Verification apres application :
-- select count(*) as categories, count(*) filter (where is_active) as categories_actives from public.categories;
-- select count(*) as sous_categories, count(*) filter (where is_active) as sous_categories_actives from public.subcategories;
-- select count(*) as produits, count(category_id) as produits_avec_categorie, count(subcategory_id) as produits_avec_sous_categorie from public.products;
