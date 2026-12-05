# Préparation Supabase + GitHub — Rmi-Dist V8 PRO

## État et périmètre

- Dépôt : https://github.com/zak199023/pararmidist
- Branche de travail : `rmi-dist-v8-pro-category-admin`
- Projet Supabase cible communiqué : `mtvejafjdxitkcwfswux`
- Ancien projet encore référencé dans le frontend : `hzosrdvaajjfenbzjxhg`
- Netlify publie le frontend statique depuis la racine du dépôt.
- Les Edge Functions restent déployées sur Supabase, séparément de Netlify.

Cette préparation ne fusionne aucune PR, ne déploie pas le site et n'exécute aucune migration distante.

## Blocage technique à lever avant la connexion

Le pré-contrôle historique du projet cible n'a pas trouvé `public.profiles`, `public.is_admin()` ni `private.is_admin()`. Les migrations V8 existantes sont incrémentales et supposent un socle déjà présent (`products`, `categories`, `subcategories`, `orders`, `profiles`, fonctions d'administration et politiques RLS). Elles ne constituent donc pas, à elles seules, une installation complète d'un projet Supabase vierge.

**Ne pas lancer les migrations incrémentales dans le projet cible tant que le socle réel n'a pas été inventorié et comparé.**

## Ordre de préparation Supabase

1. Confirmer que le tableau de bord ouvert correspond au projet `mtvejafjdxitkcwfswux`.
2. Exécuter en lecture seule `supabase/diagnostics/20261205_target_preflight.sql`.
3. Relever la structure exacte des tables et fonctions manquantes. Ne pas exporter de lignes contenant des données clients.
4. Comparer les résultats à la structure de référence sauvegardée.
5. Préparer une migration de socle adaptée au schéma constaté, avec sauvegarde vérifiée et contrôles avant/après.
6. Appliquer ensuite, dans l'ordre validé, les migrations d'acceptation des conditions, de commerce et de catégories. Vérifier leurs dépendances et les paramètres de promotion avant exécution.
7. Configurer les secrets serveur de la fonction `create-order` dans Supabase. La clé `service_role` ne doit jamais être ajoutée au frontend, à GitHub ou à Netlify.
8. Déployer la fonction Edge `create-order` seulement après validation du schéma et des secrets.

## Ordre de préparation GitHub

1. Garder les changements sur la branche V8 PRO.
2. Conserver les PR empilées dans leur ordre de dépendance : PR #8, puis PR #9, puis PR #10.
3. Ne pas fusionner directement la PR #10 dans `main` : sa base est la branche de la PR #9.
4. Exécuter les contrôles de code et les tests disponibles avant de sortir les PR du brouillon.
5. Vérifier que les deux copies du frontend restent identiques si les deux chemins sont conservés.
6. Ne jamais committer de mot de passe, de clé `service_role`, de dump contenant des données personnelles ou de fichier .env réel.

## Netlify (étape ultérieure)

- Dépôt attendu : `zak199023/pararmidist`.
- Répertoire publié : `.`.
- Fichier d'entrée : `index.html`.
- Les fonctions Supabase ne sont pas des Netlify Functions.
- Vérifier le dépôt connecté et la branche de production dans Netlify avant tout déploiement.
- Utiliser d'abord un Deploy Preview, puis tester catalogue, comptes, panier, commande et administration.
- Le frontend doit être basculé vers le projet cible uniquement après validation complète du schéma et des politiques RLS.

## Critères d'acceptation avant production

- Les tables et colonnes attendues existent et correspondent au code.
- RLS est activé et les politiques sont testées avec un compte client et un compte administrateur.
- Le compte administrateur est confirmé sans exposer ni copier de mot de passe dans GitHub.
- Les 1 344 produits historiques (ou le nombre réel constaté à l'inventaire) sont présents après transfert.
- Les catégories et sous-catégories sont intactes et les suppressions protégées.
- Les commandes sont recalculées côté serveur et aucune gestion de stock n'est déclenchée.
- Les Edge Functions et secrets serveur sont vérifiés.
- Le parcours de commande et l'espace administrateur passent les tests sur une prévisualisation.
- La production n'est publiée qu'après validation explicite.

## Scripts de référence

- Diagnostic cible en lecture seule : `supabase/diagnostics/20261205_target_preflight.sql`
- Migration catégories : `supabase/migrations/20261205_category_admin_two_table_model.sql`
- Migration acceptation des conditions : `supabase/migrations/20261203_order_terms_acceptance.sql`
- Fonction commande : `supabase/functions/create-order/index.ts`
