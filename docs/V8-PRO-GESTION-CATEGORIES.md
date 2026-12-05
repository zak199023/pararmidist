# Rmi-Dist V8 PRO — administration des catégories

## Modèle de données conservé

Cette version utilise le schéma existant à deux tables distinctes :

- public.categories : catégories principales (id, name, slug).
- public.subcategories : sous-catégories liées par category_id.
- public.products : rattachement par category_id et, facultativement, subcategory_id.

La fonctionnalité n'introduit pas categories.parent_id et ne remplace pas vos 8 catégories / 61 sous-catégories existantes. L'ancienne migration V8 fondée sur categories.parent_id n'est pas utilisée car elle correspond à un autre modèle de données.

## Fonctions prévues

### Boutique
- Filtre hiérarchique : catégorie principale puis sous-catégories.
- Seules les catégories et sous-catégories actives sont proposées publiquement.
- Les anciennes valeurs texte de products.category restent compatibles.
- Les produits continuent d'être chargés depuis Supabase.

### Administration
- Créer, renommer, réordonner, activer et désactiver les catégories principales.
- Créer, renommer, réordonner, déplacer, activer, désactiver et supprimer les sous-catégories non utilisées.
- Ajouter/modifier un produit avec une catégorie principale obligatoire et une sous-catégorie facultative.
- Le formulaire CSV accepte toujours le prix comme champ obligatoire et conserve le comportement de vente directe sans stock.

## Suppression des catégories principales : BLOCK

La suppression des catégories principales est bloquée :
- le bouton de suppression n'est pas proposé ;
- la politique RLS « Admins can delete categories » est retirée ;
- un déclencheur PostgreSQL refuse aussi une suppression directe via l'API, y compris pour un appel qui contournerait RLS.

Une sous-catégorie utilisée par un produit ne peut pas non plus être supprimée directement en base : un déclencheur PostgreSQL vérifie les références dans `public.products` et bloque l'opération. Cette protection complète le contrôle déjà présent dans l'interface d'administration.

Pour retirer une catégorie de la boutique, l'administrateur la désactive. Les catégories et les associations produits restent en base.

Une sous-catégorie ne peut être supprimée depuis l'interface que si aucun produit ne lui est associé. La clé étrangère existante reste une seconde protection.

## Migration SQL

Fichier : supabase/migrations/20261205_category_admin_two_table_model.sql

La migration :
- vérifie que les tables et colonnes attendues existent, sinon s'arrête avec un message explicite ;
- ajoute seulement sort_order et is_active aux tables categories et subcategories ;
- initialise un ordre déterministe pour les lignes historiques ;
- ajoute des index d'affichage ;
- bloque la suppression des catégories principales ;
- bloque au niveau PostgreSQL la suppression d'une sous-catégorie encore utilisée par un produit ;
- vérifie aussi les colonnes `created_at` nécessaires à l'initialisation de l'ordre avant de commencer les modifications ;
- ne réécrit aucune ligne produits lors d'un renommage : la boutique affiche les libellés depuis les relations category_id et subcategory_id.

Elle ne supprime aucune table, ligne, commande, photo ou relation de produit. Elle ne touche pas aux données Storage, Auth, promotions ou commandes.

**La migration n'a pas été exécutée sur votre Supabase distant.** Ne l'appliquez qu'après avoir vérifié le bon projet et conservé une sauvegarde.

## Installation / contrôle

1. Vérifier que la branche contient les fichiers de cette PR.
2. Sauvegarder les tables categories, subcategories et products.
3. Exécuter la migration dans SQL Editor uniquement lorsque vous autorisez cette étape.
4. Contrôler les nombres de catégories, sous-catégories et produits avant/après.
5. Tester dans l'administration : création, renommage, ordre, activation/désactivation, suppression d'une sous-catégorie utilisée (doit être refusée), suppression d'une catégorie principale (doit toujours être refusée).
6. Tester le filtre hiérarchique public et l'affectation d'un produit à une sous-catégorie.

Aucun changement de Supabase distant, de main ou de déploiement de production n'est inclus dans cette PR.
