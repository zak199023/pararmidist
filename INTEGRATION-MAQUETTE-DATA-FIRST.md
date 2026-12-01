# Rmi-Dist — intégration de la maquette pilotée par les données

## Source de vérité

- Le catalogue, les catégories, les sous-catégories, les stocks, les marques, les annonces, les tarifs de livraison et les commandes proviennent du projet Supabase existant.
- La branche de travail de référence est `dev/remove-5-percent-banner`. La branche `main` est en retard sur cette branche et n'a pas été modifiée.
- Ne pas remplacer le code actuel par le `app.js` de l'archive `Rmi-Dist-Site-Corrige.zip` : cette archive utilise une ancienne structure de catégories et d'anciens paramètres de livraison/remise.

## Adaptations

- Le catalogue public lit `categories` et `subcategories` et filtre par `category_id` / `subcategory_id`.
- Les cartes et les fiches produits affichent la catégorie principale et la sous-catégorie réelles.
- Le filtre de sous-catégorie dépend de la catégorie sélectionnée.
- Le formulaire administrateur et l'import CSV enregistrent les deux identifiants. Le CSV doit contenir `name`, `category` et `subcategory` avec les libellés exacts de Supabase.
- Le prix automatique est calculé à 62 % du prix barré de référence (−38 %). Le mode automatique exige l'URL HTTPS de la fiche produit sur `parauniversdiscount.ma`; le mode manuel reste disponible.
- Les produits en promotion ou dans « Nos offres de la semaine » restent soumis à la vérification LACDP.MA.
- Les frais de livraison sont lus depuis `shipping_rates`; le serveur applique 50 DH hors villes configurées.
- Le numéro de facture est généré dans la fonction SQL de création de commande. Le bon de commande n'affiche que l'identité commerciale Rmi-Dist; les coordonnées légales sont réservées à la facture.

## Migrations appliquées à Supabase et versionnées ici

- `20261201081752_create_invoice_number_atomically_on_order.sql`
- `20261201081810_remove_duplicate_brand_select_policy.sql`
- `20261201082135_accept_all_casablanca_checkout_zones.sql`
- `20261201083702_require_product_category_and_subcategory_links.sql`
- `20261201083802_require_competitor_source_for_automatic_prices.sql`

Ces migrations modifient les fonctions, les politiques RLS et les contraintes. Elles ne réécrivent pas les lignes du catalogue ou des commandes.

## État vérifié

- 1 344 produits; 1 301 publiés.
- 8 catégories principales et 61 sous-catégories.
- Aucun produit sans catégorie/sous-catégorie et aucun lien produit/sous-catégorie incohérent.
- 50 marques actives, 6 annonces actives, 1 produit en offre de la semaine.
- 13 tarifs de livraison configurés.
- Aucun prix automatique ni prix concurrent de référence n'est encore renseigné dans le catalogue actuel.
- Aucune commande n'existe encore; aucun achat de test n'a été créé.

## Avant la mise en production

- Activer « Leaked password protection » dans Supabase Authentication > Settings > Password Security.
- Compléter les identifiants fiscaux manquants (IF, taxe professionnelle et régime/taux TVA) avant d'émettre des factures définitives.
- Vérifier le compte administrateur et effectuer une commande de test contrôlée.
- Le paiement disponible reste le paiement à la livraison; CMI n'est pas activé.
- L'ancienne Edge Function `bright-function` n'est pas appelée par le site actuel; ne la supprimer qu'après vérification qu'aucun autre client ne l'utilise.

Aucun merge vers `main`, déploiement Netlify ou publication publique n'a été effectué.
