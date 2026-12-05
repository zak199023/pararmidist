-- Keep the exact SKU uniqueness constraint required by PostgREST upsert(onConflict: 'sku').
-- The existing case-insensitive unique index remains as an additional protection.
begin;
alter table public.products
  add constraint products_sku_key unique (sku);
commit;
