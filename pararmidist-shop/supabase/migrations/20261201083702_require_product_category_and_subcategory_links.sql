ALTER TABLE public.subcategories
  ADD CONSTRAINT subcategories_id_category_id_key UNIQUE (id, category_id);

ALTER TABLE public.products
  DROP CONSTRAINT products_category_id_fkey,
  DROP CONSTRAINT products_subcategory_id_fkey;

ALTER TABLE public.subcategories
  DROP CONSTRAINT subcategories_category_id_fkey;

ALTER TABLE public.products
  ALTER COLUMN category_id SET NOT NULL,
  ALTER COLUMN subcategory_id SET NOT NULL;

ALTER TABLE public.subcategories
  ALTER COLUMN category_id SET NOT NULL;

ALTER TABLE public.products
  ADD CONSTRAINT products_category_id_fkey
    FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE RESTRICT,
  ADD CONSTRAINT products_subcategory_category_fkey
    FOREIGN KEY (subcategory_id, category_id)
    REFERENCES public.subcategories(id, category_id) ON DELETE RESTRICT;

ALTER TABLE public.subcategories
  ADD CONSTRAINT subcategories_category_id_fkey
    FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE RESTRICT;
