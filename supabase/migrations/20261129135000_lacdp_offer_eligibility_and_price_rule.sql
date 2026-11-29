ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS lacdp_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS lacdp_verified_at timestamptz;

-- The CeraVe item below is the only product whose LACDP.MA product page was confirmed.
UPDATE public.products
SET lacdp_verified = true,
    lacdp_verified_at = COALESCE(lacdp_verified_at, now())
WHERE name = 'CeraVe Oil Control Gel-Crème Hydratant 52ml'
  AND source_url ~* '^https://(www\\.)?lacdp\\.ma(/|$)';

-- Keep non-LACDP products out of weekly offers; do not delete products or alter stock.
UPDATE public.products
SET is_featured = false
WHERE is_featured = true
  AND NOT (
    lacdp_verified = true
    AND source_url ~* '^https://(www\\.)?lacdp\\.ma(/|$)'
  );

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_lacdp_only_offers_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_lacdp_only_offers_check
  CHECK (
    (NOT is_featured AND promo_price IS NULL)
    OR (
      lacdp_verified = true
      AND source_url ~* '^https://(www\\.)?lacdp\\.ma(/|$)'
    )
  );

CREATE OR REPLACE FUNCTION public.enforce_product_business_rules()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.price_mode = 'automatic' THEN
    IF NEW.competitor_reference_price IS NULL OR NEW.competitor_reference_price <= 0 THEN
      RAISE EXCEPTION 'Le mode automatique exige le prix barré vérifié de parauniversdiscount.ma.';
    END IF;
    NEW.price := round(NEW.competitor_reference_price * 0.62, 2);
    NEW.price_formula := 'competitor_struck_price_minus_38_percent';
  ELSE
    NEW.price_formula := 'manual';
  END IF;

  IF NEW.lacdp_verified = true THEN
    IF NEW.source_url IS NULL
       OR NEW.source_url !~* '^https://(www\\.)?lacdp\\.ma(/|$)' THEN
      RAISE EXCEPTION 'La vérification fournisseur exige une URL HTTPS de lacdp.ma.';
    END IF;
    NEW.lacdp_verified_at := COALESCE(NEW.lacdp_verified_at, now());
  ELSE
    NEW.lacdp_verified_at := NULL;
  END IF;

  IF (NEW.is_featured = true OR NEW.promo_price IS NOT NULL)
     AND NOT (
       NEW.lacdp_verified = true
       AND NEW.source_url ~* '^https://(www\\.)?lacdp\\.ma(/|$)'
     ) THEN
    RAISE EXCEPTION 'Seuls les produits vérifiés chez LACDP.MA peuvent être en promotion ou dans les offres de la semaine.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_product_business_rules ON public.products;
CREATE TRIGGER trg_enforce_product_business_rules
BEFORE INSERT OR UPDATE OF price_mode, competitor_reference_price, price, price_formula,
  promo_price, is_featured, source_url, lacdp_verified
ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.enforce_product_business_rules();
