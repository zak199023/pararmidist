DO $migration$
DECLARE
  v_definition text;
  v_old text := 'elsif v_global_discount>0 then v_unit_price:=round(v_product.price*(1-v_global_discount/100),2);';
  v_new text := $replacement$elsif v_global_discount>0
    and v_product.lacdp_verified is true
    and v_product.source_url ~* '^https://(www\.)?lacdp\.ma(/|$)'
  then v_unit_price:=round(v_product.price*(1-v_global_discount/100),2);$replacement$;
BEGIN
  SELECT pg_get_functiondef(p.oid)
  INTO v_definition
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='create_order_secure'
  LIMIT 1;

  IF v_definition IS NULL THEN
    RAISE EXCEPTION 'Fonction public.create_order_secure introuvable.';
  END IF;
  IF position(v_old IN v_definition)=0 THEN
    RAISE EXCEPTION 'La branche de remise attendue est absente; migration annulée.';
  END IF;

  EXECUTE replace(v_definition,v_old,v_new);
END
$migration$;