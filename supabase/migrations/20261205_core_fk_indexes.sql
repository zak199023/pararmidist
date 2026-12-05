-- Rmi-Dist — FK indexes for catalogue and historical audit tables
begin;
create index if not exists subcategories_parent_sort_order_idx
  on public.subcategories(category_id, sort_order, name);
create index if not exists products_subcategory_category_idx
  on public.products(subcategory_id, category_id);
create index if not exists stock_movements_created_by_idx
  on public.stock_movements(created_by);
create index if not exists stock_losses_created_by_idx
  on public.stock_losses(created_by);
create index if not exists order_returns_product_id_idx
  on public.order_returns(product_id);
create index if not exists order_returns_created_by_idx
  on public.order_returns(created_by);
create index if not exists product_exchanges_returned_product_idx
  on public.product_exchanges(returned_product_id);
create index if not exists product_exchanges_replacement_product_idx
  on public.product_exchanges(replacement_product_id);
create index if not exists product_exchanges_created_by_idx
  on public.product_exchanges(created_by);
commit;
