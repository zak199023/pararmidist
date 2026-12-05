-- Rmi-Dist V8 PRO — diagnostic en lecture seule du projet Supabase cible
-- AUCUNE modification : pas de CREATE/ALTER/DROP/INSERT/UPDATE/DELETE.
-- À exécuter sur le NOUVEAU projet uniquement après vérification de son identifiant.
-- Ce script n'affiche aucune donnée personnelle, seulement structure et comptages.

-- 1) Présence et colonnes des tables utiles.
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'products', 'categories', 'subcategories', 'orders',
    'profiles', 'customer_directory', 'customers',
    'shipping_rates', 'promotion_settings'
  )
ORDER BY table_name, ordinal_position;

-- 2) État RLS.
SELECT n.nspname AS schema_name, c.relname AS table_name,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN (
    'products', 'categories', 'subcategories', 'orders',
    'profiles', 'customer_directory', 'customers',
    'shipping_rates', 'promotion_settings'
  )
ORDER BY c.relname;

-- 3) Politiques RLS.
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'products', 'categories', 'subcategories', 'orders',
    'profiles', 'customer_directory', 'customers',
    'shipping_rates', 'promotion_settings'
  )
ORDER BY tablename, policyname;

-- 4) Déclencheurs de protection des catégories.
SELECT event_object_table AS table_name, trigger_name, event_manipulation,
       action_timing, action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table IN ('categories', 'subcategories')
ORDER BY event_object_table, trigger_name;

-- 5) Comptages sans exposition des lignes ou des données clients.
DO $$
DECLARE
  table_to_check text;
  row_count bigint;
BEGIN
  FOREACH table_to_check IN ARRAY ARRAY[
    'products', 'categories', 'subcategories', 'orders',
    'profiles', 'customer_directory', 'customers',
    'shipping_rates', 'promotion_settings'
  ]
  LOOP
    IF to_regclass(format('public.%I', table_to_check)) IS NULL THEN
      RAISE NOTICE '% : TABLE ABSENTE', table_to_check;
    ELSE
      EXECUTE format('SELECT count(*) FROM public.%I', table_to_check)
        INTO row_count;
      RAISE NOTICE '% : % ligne(s)', table_to_check, row_count;
    END IF;
  END LOOP;
END
$$;

-- Interprétation :
-- Comparer les colonnes et les nombres de lignes à la sauvegarde de référence.
-- Vérifier les politiques RLS avant de connecter le frontend.
-- Ne jamais placer une clé service_role dans app.js.
-- Ce diagnostic ne crée et ne modifie aucun objet Supabase.
