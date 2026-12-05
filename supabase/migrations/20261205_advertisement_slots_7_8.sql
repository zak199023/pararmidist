-- Reserve two additional inactive advertisement slots for the eight-position storefront layout.
insert into public.advertisements(title,body,button_label,is_active,sort_order)
select v.title, 'Emplacement à compléter depuis Administration > Publicités.', 'Découvrir', false, v.sort_order
from (values ('Emplacement publicitaire 7',70),('Emplacement publicitaire 8',80)) as v(title,sort_order)
where not exists (
  select 1 from public.advertisements a where a.title = v.title
);
