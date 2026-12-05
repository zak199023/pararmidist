# Rmi-Dist V8 PRO — état réel au 5 décembre 2026

## Base Supabase cible
Projet cible : `integration-rmidist-premium` (`mtvejafjdxitkcwfswux`).

Le schéma initial a été appliqué avec succès, puis deux migrations complémentaires :
- `rmi_dist_core_bootstrap_20261205`
- `profiles_customer_metadata_20261205`
- `core_fk_indexes_20261205`

Vérifications effectuées après application :
- 14 tables publiques métier présentes et RLS activé sur chacune.
- Le rôle `anon` ne peut pas appeler les fonctions privées d'administration.
- Le rôle `authenticated` peut utiliser le helper privé via le wrapper prévu.
- Aucun trigger de décrémentation/restauration du stock n'existe.
- Les triggers présents servent à bloquer certaines suppressions et à synchroniser l'annuaire client.
- Les avis de sécurité Supabase sont vides. Les avis de performance restants concernent des index non encore utilisés sur une base nouvellement créée.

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
Le code boutique a été ajusté pour pouvoir afficher un prix de référence barré et un pourcentage pour les produits disposant d'une référence de prix automatique. Cependant, l'audit des 1 344 produits montre actuellement :
- 0 produit en `price_mode = 'automatic'`
- 0 produit avec `competitor_reference_price` renseigné
- 43 produits avec `competitor_average_price` renseigné

Il ne faut donc pas inventer un ancien prix pour afficher artificiellement une réduction de 38 %. La donnée de prix initial doit être définie clairement avant d'activer cette présentation sur tout le catalogue. La remise de campagne reste gérée séparément.

## Ce qui reste à faire
1. Créer/inviter le compte administrateur dans le projet cible et lui attribuer le rôle après vérification.
2. Déployer la fonction Edge `create-order` et vérifier ses secrets côté Supabase.
3. Tester l'inscription, connexion admin, catalogue, import CSV, commande et annulation.
4. Vérifier la règle exacte du prix initial et de la remise de 38 % avant de généraliser l'affichage.
5. Basculer `app.js` de l'ancienne URL Supabase vers la nouvelle URL et la clé publishable du projet cible.
6. Créer et déployer le site Netlify.

Aucun déploiement Netlify n'a été effectué. L'ancienne base n'a pas été supprimée ni modifiée.
