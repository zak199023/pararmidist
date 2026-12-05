-- Preserve the verified supplier pricing and promotion rules from the source database.
begin;

create or replace function public.enforce_product_business_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.price_mode = 'automatic' then
    if new.competitor_reference_price is null or new.competitor_reference_price <= 0 then
      raise exception 'Le mode automatique exige le prix barré vérifié de parauniversdiscount.ma.';
    end if;
    if new.competitor_sources is null
       or new.competitor_sources !~* '^https://'
       or lower(split_part(split_part(new.competitor_sources, '/', 3), ':', 1))
          not in ('parauniversdiscount.ma', 'www.parauniversdiscount.ma') then
      raise exception 'Le mode automatique exige une URL HTTPS du produit sur parauniversdiscount.ma.';
    end if;
    new.price := round(new.competitor_reference_price * 0.62, 2);
    new.price_formula := 'competitor_struck_price_minus_38_percent';
  else
    new.price_formula := 'manual';
  end if;

  if new.lacdp_verified = true then
    if new.source_url is null
       or new.source_url !~* '^https://'
       or lower(split_part(split_part(new.source_url, '/', 3), ':', 1))
          not in ('lacdp.ma', 'www.lacdp.ma') then
      raise exception 'La vérification fournisseur exige une URL HTTPS de lacdp.ma.';
    end if;
    new.lacdp_verified_at := coalesce(new.lacdp_verified_at, now());
  else
    new.lacdp_verified_at := null;
  end if;

  if (new.is_featured = true or new.promo_price is not null)
     and not (
       new.lacdp_verified = true
       and new.source_url is not null
       and new.source_url ~* '^https://'
       and lower(split_part(split_part(new.source_url, '/', 3), ':', 1))
           in ('lacdp.ma', 'www.lacdp.ma')
     ) then
    raise exception 'Seuls les produits vérifiés chez LACDP.MA peuvent être en promotion ou dans les offres de la semaine.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_product_business_rules on public.products;
create trigger trg_enforce_product_business_rules
before insert or update of price_mode, competitor_reference_price, price, price_formula,
  promo_price, is_featured, source_url, lacdp_verified
on public.products
for each row execute function public.enforce_product_business_rules();

revoke all on function public.enforce_product_business_rules() from public, anon, authenticated;

commit;
