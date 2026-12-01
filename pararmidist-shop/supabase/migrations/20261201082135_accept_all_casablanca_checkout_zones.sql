CREATE OR REPLACE FUNCTION public.create_order_secure(p_customer jsonb, p_items jsonb, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 v_name text; v_phone text; v_email text; v_city text; v_address text; v_notes text;
 v_zone text; v_zone_code text; v_phone_normalized text; v_city_normalized text;
 v_shipping_fee numeric; v_subtotal_before_discount numeric:=0; v_discount_amount numeric:=0;
 v_subtotal numeric:=0; v_total numeric:=0; v_global_discount numeric:=0;
 v_item jsonb; v_product record; v_order_items jsonb:='[]'::jsonb; v_product_id uuid;
 v_quantity integer; v_base_price numeric; v_unit_price numeric; v_order_number text; v_invoice_number text;
 v_saved_order public.orders%rowtype;
begin
 if jsonb_typeof(p_customer)<>'object' then raise exception 'Informations client invalides'; end if;
 v_name:=btrim(coalesce(p_customer->>'customer_name',''));
 v_phone:=btrim(coalesce(p_customer->>'phone',''));
 v_email:=nullif(btrim(coalesce(p_customer->>'email','')),'');
 v_city:=btrim(coalesce(p_customer->>'city',''));
 v_address:=btrim(coalesce(p_customer->>'address',''));
 v_notes:=nullif(btrim(coalesce(p_customer->>'notes','')),'');
 v_zone:=nullif(btrim(coalesce(p_customer->>'customer_zone','')),'');
 v_zone_code:=upper(nullif(btrim(coalesce(p_customer->>'zone_code','')),''));
 v_phone_normalized:=regexp_replace(v_phone,'[^0-9]','','g');
 if v_name='' or v_phone='' or v_city='' or v_address='' then raise exception 'Nom, téléphone, ville et adresse obligatoires'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>40 then raise exception 'Panier invalide'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(v_item)<>'object' or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
   or coalesce(v_item->>'quantity','') !~ '^[0-9]+$' or (v_item->>'quantity')::integer not between 1 and 50
  then raise exception 'Article ou quantité invalide'; end if;
 end loop;
 v_city_normalized:=translate(lower(regexp_replace(btrim(v_city),'[[:space:]]+',' ','g')),
  'àáâãäåèéêëìíîïòóôõöùúûüýÿçñ','aaaaaaeeeeiiiiooooouuuuyycn');
 if v_city_normalized='casablanca' then
  if v_zone is null or v_zone_code is null then raise exception 'Veuillez choisir votre quartier ou zone de Casablanca'; end if;
  if v_zone_code not in ('ANF','ANS','AID','COR','BOU','RAC','GAU','MAA','PAL','OAS','CIL','CFC','VFL','RIV','FBR','BEA','SBY','CAL','SMA','CAS','POL','INA','HHA','ACH','OUL','LIS','AFD','MST','AME','HAB','DER','BEL','HOP','DGH','HMO','RNO','ASE','SBE','SMO','BMS','SBT','MRD','SOT','MCH','BSK','VVE','DAB','TAM','NOU','TMI','MED','ZEN','MOH') then
   raise exception 'Zone géographique non reconnue';
  end if;
 else v_zone:=null; v_zone_code:='EXT'; end if;
 if v_city_normalized='casablanca' then v_shipping_fee:=0;
 else
  select sr.shipping_fee into v_shipping_fee from public.shipping_rates sr
  where translate(lower(regexp_replace(btrim(sr.city),'[[:space:]]+',' ','g')),
   'àáâãäåèéêëìíîïòóôõöùúûüýÿçñ','aaaaaaeeeeiiiiooooouuuuyycn')=v_city_normalized
   and sr.is_active=true limit 1;
  if not found then v_shipping_fee:=50; end if;
 end if;
 select case when active is true and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>=now())
  then greatest(0,least(90,discount_rate)) else 0 end into v_global_discount
 from public.promotion_settings where id=1;
 v_global_discount:=coalesce(v_global_discount,0);
 for v_product_id,v_quantity in
  select (value->>'product_id')::uuid,sum((value->>'quantity')::integer)::integer
  from jsonb_array_elements(p_items) group by (value->>'product_id')::uuid order by (value->>'product_id')::uuid
 loop
  select * into v_product from public.products where id=v_product_id for update;
  if not found then raise exception 'Produit introuvable'; end if;
  if v_product.published is not true then raise exception 'Produit indisponible : %',v_product.name; end if;
  if v_product.stock<v_quantity then raise exception 'Stock insuffisant pour : %',v_product.name; end if;
  v_base_price:=v_product.price;
  if v_product.promo_price is not null and v_product.promo_price>0 and v_product.promo_price<v_product.price then v_unit_price:=v_product.promo_price;
  elsif v_global_discount>0
    and v_product.lacdp_verified is true
    and v_product.source_url ~* '^https://(www\.)?lacdp\.ma(/|$)'
  then v_unit_price:=round(v_product.price*(1-v_global_discount/100),2);
  else v_unit_price:=v_product.price; end if;
  v_subtotal_before_discount:=v_subtotal_before_discount+v_base_price*v_quantity;
  v_discount_amount:=v_discount_amount+(v_base_price-v_unit_price)*v_quantity;
  v_order_items:=v_order_items||jsonb_build_array(jsonb_build_object(
   'product_id',v_product.id,'name',v_product.name,'sku',v_product.sku,'quantity',v_quantity,
   'base_unit_price',v_base_price,'unit_price',v_unit_price,
   'discount_rate',case when v_base_price>0 then round((v_base_price-v_unit_price)/v_base_price*100,2) else 0 end,
   'line_total',v_unit_price*v_quantity));
 end loop;
 v_subtotal:=v_subtotal_before_discount-v_discount_amount; v_total:=v_subtotal+v_shipping_fee;
 v_order_number:='PRD-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS')||'-'||upper(substr(gen_random_uuid()::text,1,6));
 v_invoice_number:='FAC-'||to_char(clock_timestamp(),'YYYY')||'-'||v_order_number;
 insert into public.orders(user_id,order_number,customer_name,phone,email,city,address,notes,customer_zone,zone_code,
  items,subtotal,subtotal_before_discount,discount_amount,shipping_fee,total,payment_method,status,invoice_number,invoiced_at)
 values(p_user_id,v_order_number,v_name,v_phone,v_email,v_city,v_address,v_notes,v_zone,v_zone_code,
  v_order_items,v_subtotal,v_subtotal_before_discount,v_discount_amount,v_shipping_fee,v_total,'cash_on_delivery','pending',v_invoice_number,clock_timestamp())
 returning * into v_saved_order;
 for v_item in select value from jsonb_array_elements(v_order_items) loop
  insert into public.stock_movements(product_id,order_id,movement_type,quantity_change,reason,reference_key,created_by)
  values((v_item->>'product_id')::uuid,v_saved_order.id,'sale',-((v_item->>'quantity')::integer),
   'Vente - commande '||v_order_number,'sale:'||v_saved_order.id::text||':'||(v_item->>'product_id'),p_user_id);
 end loop;
 return to_jsonb(v_saved_order);
end; $function$
;
