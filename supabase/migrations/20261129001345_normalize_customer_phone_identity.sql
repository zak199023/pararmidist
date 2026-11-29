create or replace function public.normalize_customer_phone(p_phone text)
returns text language plpgsql immutable set search_path = ''
as $$
declare v_digits text;
begin
 v_digits := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
 if v_digits like '00212%' and length(v_digits)=14 then return '0' || substr(v_digits,6);
 elsif v_digits like '212%' and length(v_digits)=12 then return '0' || substr(v_digits,4);
 elsif length(v_digits)=9 and left(v_digits,1) in ('5','6','7') then return '0' || v_digits;
 end if;
 return v_digits;
end;
$$;
revoke all on function public.normalize_customer_phone(text) from public, anon, authenticated;
with ranked as (
 select id, row_number() over(partition by public.normalize_customer_phone(phone) order by created_at,id) as rn
 from public.customer_directory
)
delete from public.customer_directory d using ranked r where d.id=r.id and r.rn>1;
update public.customer_directory set phone_normalized=public.normalize_customer_phone(phone);
create or replace function public.sync_customer_directory_from_order()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_phone text;
begin
 v_phone := public.normalize_customer_phone(new.phone);
 if length(v_phone)<6 or length(v_phone)>20 then return new; end if;
 insert into public.customer_directory(phone_normalized,phone,full_name,email,city,first_order_at,last_order_at)
 values(v_phone,new.phone,new.customer_name,new.email,new.city,new.created_at,new.created_at)
 on conflict(phone_normalized) do update set
  phone=excluded.phone,
  full_name=coalesce(nullif(excluded.full_name,''),public.customer_directory.full_name),
  email=coalesce(nullif(excluded.email,''),public.customer_directory.email),
  city=coalesce(nullif(excluded.city,''),public.customer_directory.city),
  first_order_at=least(public.customer_directory.first_order_at,excluded.first_order_at),
  last_order_at=greatest(public.customer_directory.last_order_at,excluded.last_order_at),
  updated_at=now();
 return new;
end;
$$;
revoke all on function public.sync_customer_directory_from_order() from public, anon, authenticated;
insert into public.customer_directory(phone_normalized,phone,full_name,email,city,first_order_at,last_order_at)
select normalized_phone,phone,customer_name,email,city,first_order_at,last_order_at
from (
 select distinct on (normalized_phone)
  public.normalize_customer_phone(phone) as normalized_phone,phone,customer_name,email,city,
  min(created_at) over(partition by public.normalize_customer_phone(phone)) as first_order_at,
  max(created_at) over(partition by public.normalize_customer_phone(phone)) as last_order_at,
  created_at
 from public.orders
 where length(public.normalize_customer_phone(phone)) between 6 and 20
 order by normalized_phone,created_at desc
) latest
on conflict(phone_normalized) do update set
 phone=excluded.phone,
 full_name=coalesce(nullif(excluded.full_name,''),public.customer_directory.full_name),
 email=coalesce(nullif(excluded.email,''),public.customer_directory.email),
 city=coalesce(nullif(excluded.city,''),public.customer_directory.city),
 first_order_at=least(public.customer_directory.first_order_at,excluded.first_order_at),
 last_order_at=greatest(public.customer_directory.last_order_at,excluded.last_order_at),
 updated_at=now();