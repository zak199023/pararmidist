# Rmi-Dist — préparation d’intégration V8

## Périmètre
La version de référence est l’archive `Rmi-Dist-Fond-Rose-Dore-Plus-Visible.zip`.
Cette préparation est effectuée sur la branche `rmi-dist-v8-integration`. La branche `main` et le site en production ne sont pas modifiés.

## Vérifications de la base Supabase
État vérifié après deux ajustements additifs :
- produits : 1 344 (inchangé)
- catégories : 8 (inchangé)
- sous-catégories : 61 (inchangé)
- marques : 50 (inchangé)
- commandes : 3 (inchangé)
- clients : 2 (inchangé)
- profils : 1 (inchangé)

Aucune ligne produit, commande, client ou catégorie n’a été supprimée.
Aucun lien produit/catégorie ou produit/sous-catégorie invalide n’a été détecté.

Ajustements de compatibilité déjà appliqués :
- `products.subcategory_id` accepte désormais `NULL`, pour permettre les produits sans sous-catégorie.
- `orders.discount_rate` existe avec une valeur par défaut de 0, pour assurer la compatibilité avec le traitement actuel des commandes.

La promotion générale reste désactivée (`active = false`). Le taux configuré de 5 % n’a pas été activé.

## Éléments de l’archive à ne pas déployer tels quels
- Ne pas exécuter `supabase/migrations/20261202_set_15_percent_discount.sql` : cette migration active une remise générale de 15 %, contrairement à la consigne de conserver les promotions désactivées.
- Ne pas remplacer la fonction Edge `create-order` par la version de l’archive sans adaptation et tests : son traitement de remise et ses champs de commande diffèrent de la fonction actuellement déployée.
- La migration de catégories `20261125_v8_product_categories.sql` doit être comparée au schéma en production avant toute utilisation : elle propose un modèle `categories.parent_id` qui ne correspond pas au modèle actuel `categories` + `subcategories`.
- Le frontend de l’archive utilise `search_history`, table absente du schéma actuel. Cette fonctionnalité doit être rendue facultative ou accompagnée d’une migration contrôlée avant activation.

## État GitHub
- Dépôt : `zak199023/pararmidist`
- Branche de préparation : `rmi-dist-v8-integration`
- La branche `main` n’a pas été modifiée.
- Aucun déploiement Cloudflare n’a été lancé.

## Prochaine étape technique
Transférer les fichiers frontend et ressources statiques de l’archive vers cette branche, puis effectuer une vérification des références d’assets, du chargement du catalogue, des filtres et du parcours de commande. Les fonctions Supabase et migrations sensibles doivent rester séparées jusqu’à validation.
