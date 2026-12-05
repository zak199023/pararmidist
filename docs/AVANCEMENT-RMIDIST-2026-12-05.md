# Rmi-Dist V8 PRO — état réel au 5 décembre 2026

## Base Supabase cible
Projet cible : `integration-rmidist-premium` (`mtvejafjdxitkcwfswux`).

Le schéma initial a été appliqué avec succès, puis sept migrations complémentaires :
- `rmi_dist_core_bootstrap_20261205`
- `profiles_customer_metadata_20261205`
- `core_fk_indexes_20261205`
- `products_sku_unique_constraint_20261205`
- `product_business_rules_20261205`

Vérifications effectuées après application :
- 16 tables publiques métier présentes et RLS activé sur chacune.
- Le rôle `anon` ne peut pas appeler les fonctions privées d'administration.
- Le rôle `authenticated` peut utiliser le helper privé via le wrapper prévu.
- Les visiteurs peuvent enregistrer des événements de recherche limités aux identifiants de produits publiés, mais ne peuvent pas lire les événements bruts ; seule la popularité agrégée est exposée.
- Aucun trigger de décrémentation/restauration du stock n'existe.
- Les triggers présents servent à bloquer certaines suppressions et à synchroniser l'annuaire client.
- Les avis de sécurité Supabase sont vides. Les avis de performance restants concernent des index non encore utilisés sur une base nouvellement créée.
- Le test transactionnel de la règle automatique a confirmé qu'un prix de référence de 100 MAD devient 62 MAD, puis le test a été annulé (aucune donnée de test conservée).
- Le test transactionnel de commande a confirmé que les mouvements de stock restent à 5 avant/après ; la commande de test a été annulée.
- Le test de l'API publique confirme que les visiteurs anonymes voient les 1 301 produits publiés, tandis que les commandes ne sont pas accessibles en lecture anonyme.
- La contrainte SKU exacte a été testée avec un UPSERT transactionnel, puis annulée.
- 1 329 images produit utilisent des URL HTTP(S) externes et 15 produits n'ont pas d'image ; aucune URL image ne dépend de l'ancien projet Supabase.

## Données transférées depuis la base source
La copie a été réalisée par lots, en conservant les identifiants des données métier et sans modifier l'ancienne base.

| Donnée | Lignes copiées |
|---|---:|
| Catégories | 8 |
| Sous-catégories | 61 |
| Produits | 1 344 |
| Marques | 50 |
| Publicités | 6 |
| Tarifs de livraison | 13 |
| Paramètres promotionnels | 1 |
| Annuaire client | 3 |
| Commandes | 4 |
| Mouvements historiques de stock | 5 |

Les contrôles préalables ont trouvé 1 344 produits avec prix valides, catégories et sous-catégories cohérentes, aucun SKU en doublon insensible à la casse et aucune remise produit invalide. Les commandes historiques respectaient les contrôles de montants et de format des articles.

## Protection des comptes et commandes historiques
- Aucun utilisateur Auth, mot de passe ou hash n'a été copié.
- Le profil de l'ancien administrateur n'a pas été transféré car il référence l'ancien utilisateur Auth.
- Les 4 commandes ont été transférées avec `user_id = NULL` pour éviter de les rattacher à un UUID Auth absent de la nouvelle base.
- Le trigger d'inscription crée maintenant un profil `customer` par défaut ; l'attribution du rôle `admin` reste une opération séparée après vérification de l'identité.

## Vente directe sans stock
- Les données historiques du champ `products.stock` sont conservées pour audit, mais l'application actuelle ne référence pas ce champ.
- Les commandes ne consultent pas le stock.
- Aucun mouvement n'est créé à la commande ou à l'annulation.
- Les 5 anciens mouvements sont conservés dans la table d'historique.

## Prix et remise
Le garde-fou SQL fournisseur d'origine est restauré : un produit en mode automatique doit fournir un prix barré et une URL HTTPS parauniversdiscount.ma ; le prix boutique est alors calculé à 62 % du prix barré (remise 38 %). Les règles de promotion et de vérification LACDP sont aussi réactivées. Le code boutique affiche le prix de référence barré et le pourcentage calculé pour ces produits. Cependant, l'audit des 1 344 produits montre actuellement :
- 0 produit en `price_mode = 'automatic'`
- 0 produit avec `competitor_reference_price` renseigné
- 43 produits avec `competitor_average_price` renseigné

Il ne faut donc pas inventer un ancien prix pour afficher artificiellement une réduction de 38 %. La donnée de prix initial doit être définie clairement avant d'activer cette présentation sur tout le catalogue. La remise de campagne reste gérée séparément.

## Boutique — améliorations de l'interface
- Une section « Mes favoris » a été ajoutée, avec cœur sur chaque fiche produit et sauvegarde locale dans le navigateur.
- Une section « Meilleures ventes & promotions » affiche les produits marqués en vedette et les produits avec prix promotionnel.
- Les publicités actives sont chargées depuis Supabase et affichées dans une grille responsive à plusieurs tailles. Huit emplacements sont maintenant présents dans l'administration : 6 annonces actives avec image et 2 emplacements réservés inactifs à compléter.
- Les 50 marques sont affichées ; 3 disposent actuellement d'un logo et les autres apparaissent sous forme de nom.
- L'administration comporte maintenant des onglets pour créer, modifier, activer/désactiver et supprimer les publicités et les marques.
- La section « Les plus recherchés » enregistre uniquement les identifiants des produits affichés après une recherche (pas le texte saisi ni l'identité du visiteur). Une fonction renvoie uniquement les statistiques agrégées de popularité. Les événements bruts ne sont pas lisibles par les visiteurs.

## Ce qui reste à faire
1. Créer/inviter le compte administrateur dans le projet cible et lui attribuer le rôle après vérification.
2. Tester l'inscription, la connexion admin, le catalogue, les favoris, les tendances de recherche, les publicités, les marques, la sélection vedette et l'import CSV.
3. Tester la commande et l'annulation depuis un navigateur avec la fonction Edge déployée.
4. Vérifier les données d'origine du prix barré pour les produits non encore en mode automatique.
5. Créer et déployer le site Netlify.

Le fichier `app.js` de la branche pointe désormais vers l'URL et la clé publishable de la base cible. La fonction Edge `create-order` est active avec `verify_jwt=false` pour permettre les commandes invitées ; elle valide elle-même un éventuel jeton client. Aucun test de commande depuis un navigateur n'a encore été réalisé ; l'environnement d'exécution de ce chat ne peut pas joindre directement l'endpoint HTTP. Aucun déploiement Netlify n'a été effectué. L'ancienne base n'a pas été supprimée ni modifiée.
