# Rmi-Dist — installation du schéma cible

## Fichier de préparation
`001-rmidist-core-schema.sql` est un bootstrap SQL transactionnel préparé à partir du dump de structure fourni et des besoins de l'application V8 PRO.

Il est destiné uniquement au projet Supabase cible confirmé :
- Projet : `integration-rmidist-premium`
- ID : `mtvejafjdxitkcwfswux`

Il ne doit pas être exécuté sur l'ancienne base source.

## Ce que le bootstrap crée
- Catalogue : catégories, sous-catégories, produits
- Commandes et profils
- Paramètres de promotion et tarifs de livraison
- Marques, publicités
- Annuaire client et vue de synthèse
- Tables historiques stock, pertes, retours et échanges
- Fonction de vérification du rôle administrateur et politiques RLS

## Décision importante concernant le stock
Le champ historique `products.stock` et les tables d'historique sont conservés pour permettre l'archivage et le transfert des anciennes données. En revanche, le bootstrap ne crée aucun trigger de mouvement de stock, aucune fonction de décrémentation/restauration et aucune vérification de disponibilité de stock lors d'une commande. Le flux de vente directe reste indépendant du stock.

## Garde-fous
- Le script s'arrête si des tables existent déjà dans `public`.
- Il n'efface aucune table, ligne ou donnée.
- Il ne crée pas de compte Auth et ne copie aucun mot de passe.
- Il ne contient aucune donnée client ou produit.
- Il n'expose jamais la clé `service_role`.
- Il n'active pas de déploiement Netlify ni de fonction Edge.

## Ordre de travail
1. Vérifier une dernière fois que le projet cible est vide et qu'il s'agit bien du projet `mtvejafjdxitkcwfswux`.
2. Examiner le SQL complet dans ce dossier.
3. Exécuter le bootstrap sur le projet cible uniquement après validation explicite de l'application SQL.
4. Vérifier les tables, contraintes, privilèges et politiques RLS.
5. Importer séparément les données métier depuis les sauvegardes locales : catégories, sous-catégories, produits, commandes, tarifs, promotions, marques, publicités et historiques.
6. Créer/inviter le compte administrateur cible, puis attribuer `profiles.role = 'admin'` à son UUID vérifié.
7. Déployer la fonction `create-order` après avoir configuré les secrets côté Supabase.
8. Tester catalogue public, connexion admin, import CSV, commande, annulation, notifications et absence de mouvements de stock.
9. Basculer ensuite le frontend vers le projet cible et créer le site Netlify.

## Tests obligatoires avant ouverture
- Un visiteur anonyme lit uniquement les produits publiés et les données publiques prévues.
- Un client connecté ne lit que ses propres commandes.
- Un administrateur lit et modifie les données d'administration.
- Un non-administrateur ne peut pas attribuer le rôle admin.
- La suppression d'une catégorie principale est bloquée.
- Une sous-catégorie utilisée par un produit ne peut pas être supprimée.
- Une commande valide est créée même si `products.stock = 0`.
- Après une commande ou une annulation, `products.stock` et `stock_movements` ne changent pas.
- Une commande ne peut pas être créée directement par un visiteur via l'API Data REST.
- Le montant total et les remises sont recalculés côté serveur.

## État de l'exécution
Préparation GitHub uniquement. Le bootstrap n'a pas été exécuté. Le projet Supabase source et le projet cible n'ont pas été modifiés. Aucun import de données ni déploiement n'a été effectué.
