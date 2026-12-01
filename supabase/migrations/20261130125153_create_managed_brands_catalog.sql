create table if not exists public.brands (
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

create unique index if not exists brands_name_ci_uidx
  on public.brands (lower(btrim(name)));

alter table public.brands enable row level security;

grant select on public.brands to anon, authenticated;
grant insert, update, delete on public.brands to authenticated;

drop policy if exists "Active brands are public" on public.brands;
create policy "Active brands are public"
  on public.brands for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins manage all brands" on public.brands;
create policy "Admins manage all brands"
  on public.brands for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

insert into public.brands (name, sort_order)
values
 ('ACM',10),('Aromatica',20),('Auracos',30),('Avril',40),('Bepanthen',50),
 ('CAP Hair',60),('CC Pharma',70),('CeraVe',80),('Covermark',90),('Cytelane',100),
 ('DCP',110),('DermaDoc',120),('Dermo-Soins',130),('Dermoderm',140),('DUO LP',150),
 ('Ecosnug',160),('Elementrē',170),('Eucerin',180),('Forte Pharma',190),('Gilbert',200),
 ('GPH Diffusion',210),('Hérôme',220),('Kundal',230),('La Roche-Posay',240),('LCP',250),
 ('Lilyeve',260),('Mammia',270),('Maraya Skin Lab',280),('Medicube',290),('NeoSoins',300),
 ('Neutrogena',310),('NiacinAZ',320),('Niya Skin Cosmetics',330),('Novafix',340),('Nuhanciam',350),
 ('Numbuzin',360),('Nuxe',370),('NYDA',380),('Perfectil',390),('Rayonnelle',400),
 ('Rogé Cavaillès',410),('Santarome',420),('Spirit Pharma',430),('SVR',440),('Touderm',450),
 ('Uriage',460),('Vichy',470),('Vitall+',480),('Zeera',490),('Zenska',500)
on conflict do nothing;
