-- Rmi-Dist — customer profile fields and automatic profile creation
begin;

alter table public.profiles
  add column if not exists full_name text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists city text,
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name, email)
  values (
    new.id,
    'customer',
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(btrim(coalesce(new.email, '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_rmidist on auth.users;
create trigger on_auth_user_created_rmidist
after insert on auth.users
for each row execute function public.handle_new_user_profile();

comment on column public.profiles.role is
  'Rôle attribué côté serveur/administration ; ne jamais le dériver de user_metadata.';
comment on function public.handle_new_user_profile() is
  'Crée un profil client par défaut à l’inscription. Le rôle admin doit être attribué séparément après vérification.';

commit;
