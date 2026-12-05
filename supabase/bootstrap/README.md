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

## État réel au 5 décembre 2026
Le bootstrap a été appliqué au projet cible `mtvejafjdxitkcwfswux`, puis les migrations de profil client, d'index SKU, d'index de clés étrangères, de règles de prix fournisseur, de popularité de recherche et de deux emplacements publicitaires supplémentaires ont été appliquées et vérifiées.

Données copiées depuis l'ancienne base, sans modification de la source :
- 8 catégories et 61 sous-catégories
- 1 344 produits
- 50 marques et 6 publicités
- 13 tarifs de livraison et 1 configuration promotionnelle
- 3 fiches de l'annuaire client
- 4 commandes et 5 mouvements historiques de stock

Les commandes importées ont `user_id = NULL` car les identités Auth ne sont pas copiées automatiquement. Le compte administrateur cible doit être créé/invité séparément puis promu après vérification de son UUID. Aucun mot de passe ni hash Auth n'a été transféré.

Le champ historique `products.stock` a été conservé tel quel pour ne pas détruire les données, mais aucune fonction/trigger de vente ne le lit ou ne le modifie. Les 5 mouvements historiques sont conservés comme audit ; aucune nouvelle écriture de mouvement n'est liée au checkout.

La base source reste intacte. La fonction Edge `create-order` est maintenant déployée (JWT gateway désactivé car la fonction valide elle-même les sessions facultatives et accepte les commandes invitées). Le frontend de la branche pointe désormais vers le nouveau projet Supabase. Netlify n'a pas encore été créé/déployé.
