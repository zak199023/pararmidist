CREATE OR REPLACE FUNCTION public.enforce_product_business_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.price_mode = 'automatic' THEN
    IF NEW.competitor_reference_price IS NULL OR NEW.competitor_reference_price <= 0 THEN
      RAISE EXCEPTION 'Le mode automatique exige le prix barré vérifié de parauniversdiscount.ma.';
    END IF;
    IF NEW.competitor_sources IS NULL
       OR NEW.competitor_sources !~* '^https://'
       OR lower(split_part(split_part(NEW.competitor_sources, '/', 3), ':', 1))
          NOT IN ('parauniversdiscount.ma', 'www.parauniversdiscount.ma') THEN
      RAISE EXCEPTION 'Le mode automatique exige une URL HTTPS du produit sur parauniversdiscount.ma.';
    END IF;
    NEW.price := round(NEW.competitor_reference_price * 0.62, 2);
    NEW.price_formula := 'competitor_struck_price_minus_38_percent';
  ELSE
    NEW.price_formula := 'manual';
  END IF;

  IF NEW.lacdp_verified = true THEN
    IF NEW.source_url IS NULL
       OR NEW.source_url !~* '^https://'
       OR lower(split_part(split_part(NEW.source_url, '/', 3), ':', 1)) NOT IN ('lacdp.ma', 'www.lacdp.ma') THEN
      RAISE EXCEPTION 'La vérification fournisseur exige une URL HTTPS de lacdp.ma.';
    END IF;
    NEW.lacdp_verified_at := COALESCE(NEW.lacdp_verified_at, now());
  ELSE
    NEW.lacdp_verified_at := NULL;
  END IF;

  IF (NEW.is_featured = true OR NEW.promo_price IS NOT NULL)
     AND NOT (
       NEW.lacdp_verified = true
       AND NEW.source_url IS NOT NULL
       AND NEW.source_url ~* '^https://'
       AND lower(split_part(split_part(NEW.source_url, '/', 3), ':', 1)) IN ('lacdp.ma', 'www.lacdp.ma')
     ) THEN
    RAISE EXCEPTION 'Seuls les produits vérifiés chez LACDP.MA peuvent être en promotion ou dans les offres de la semaine.';
  END IF;

  RETURN NEW;
END;
$function$
;
