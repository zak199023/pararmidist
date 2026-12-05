-- Enregistrer l'acceptation des conditions de commande sans modifier les commandes existantes.
alter table public.orders
  add column if not exists terms_accepted boolean not null default false;

alter table public.orders
  add column if not exists terms_accepted_at timestamptz;
