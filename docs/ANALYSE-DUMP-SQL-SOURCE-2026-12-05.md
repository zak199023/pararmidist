# Analyse du dump SQL source — Rmi-Dist
Date : 2026-12-05

## Portée
Analyse statique du SQL fourni dans la conversation. Aucun SQL n'a été exécuté. Aucune base distante n'a été modifiée. La base source doit rester intacte.

Projet cible confirmé : `mtvejafjdxitkcwfswux` (`integration-rmidist-premium`).
Dépôt : `zak199023/pararmidist`.
Branche de travail : `rmi-dist-v8-pro-category-admin`.

## Structure repérée
Le dump contient les définitions publiques de :
- `products`, `categories`, `subcategories`, `brands`, `advertisements`
- `orders`, `profiles`, `customer_directory`, vue `customers`
- `shipping_rates`, `promotion_settings`
- `order_returns`, `product_exchanges`, `stock_losses`, `stock_movements`
- séquence `customer_code_seq`
- fonctions métier, index, contraintes, clés étrangères, triggers et politiques RLS.

## Écarts et risques à traiter avant migration

### 1. Fonction administrateur incomplète dans le dump transmis
`public.is_admin()` délègue à `private.is_admin()`, mais la définition de cette dernière fonction et la création du schéma `private` ne figurent pas dans le texte fourni.
Action : reconstruire le schéma privé et la fonction de contrôle d'accès avec `auth.uid()`, en limitant les privilèges et en évitant toute exposition du schéma privé à l'API publique. Vérifier ensuite les politiques RLS avec un compte administrateur réel.

### 2. Ancien parcours de commande dépendant du stock
`public.create_order_secure()` :
- verrouille les lignes produits ;
- refuse une commande si le stock est insuffisant ;
- insère des mouvements `sale` négatifs.
Le trigger `trg_apply_stock_movement` modifie ensuite `products.stock`.
Le trigger de restauration réinjecte aussi du stock lors d'une annulation.
Action : ne pas installer ni exposer cette ancienne fonction de commande dans le nouveau parcours. Utiliser le parcours serveur de commande sans lecture, vérification, décrémentation ou restauration de stock. Ne pas créer les triggers de mouvement/retour/perte/échange qui modifient le stock. Les tables et données historiques de stock peuvent être conservées sans être reliées à la vente directe.

### 3. Champs de prix et règles commerciales
La colonne `products.price` est `NOT NULL` et positive. Cette contrainte doit rester en base.
Le champ de prix facultatif concerne uniquement l'interface d'administration lors de la modification d'un produit existant : si le champ est vide, conserver le prix actuel ; pour un nouveau produit, un prix valide reste obligatoire.
La fonction `enforce_product_business_rules()` impose aussi des conditions sur les promotions, les produits vedettes et les URL fournisseurs. Ces règles doivent être comparées au fonctionnement actuel du site avant d'être réinstallées.

### 4. Catégories hiérarchiques
Le dump contient les tables `categories` et `subcategories`, avec clés étrangères restrictives, mais pas les colonnes d'administration hiérarchique ajoutées ensuite (`sort_order`, `is_active`).
Action : ajouter ces champs de façon additive avec valeurs par défaut, sans recréer ni supprimer les catégories. Bloquer la suppression d'une catégorie principale ; autoriser sa désactivation. Empêcher la suppression d'une sous-catégorie encore utilisée par un produit.

### 5. Authentification et profil administrateur
Les clés étrangères de `profiles` et des commandes référencent `auth.users`. Le dump public ne migre pas les comptes Auth.
Action : ne pas copier directement les empreintes de mot de passe ou les secrets Auth. Créer/inviter un compte administrateur dans le projet cible, puis créer/valider son profil avec le rôle `admin` après vérification de son identité.

### 6. Vue clients et données personnelles
La vue `customers` dépend de `orders`, `customer_directory` et `normalize_customer_phone()`. Les commandes et annuaires clients contiennent des données personnelles.
Action : migrer ces données uniquement depuis une sauvegarde maîtrisée, avec contrôle des volumes et accès administrateur strict. Ne pas publier de données clients ni les inclure dans les fichiers Git.

### 7. Dépendances et ordre de création
Les fonctions et vues font référence à plusieurs tables, séquences, fonctions et au schéma Auth. Une exécution brute du dump dans une base vide peut échouer si les objets ne sont pas créés dans le bon ordre.
Action : convertir le dump en migrations versionnées, ordonnées et testables, puis appliquer d'abord le schéma, ensuite les politiques RLS et enfin les fonctions métier compatibles avec la vente directe.

## Plan de migration sûr
1. Relever une dernière fois l'état vide de la cible et conserver la source intacte.
2. Construire une migration initiale pour les tables, séquences, contraintes et index nécessaires.
3. Ajouter le modèle hiérarchique des catégories.
4. Ajouter les fonctions d'administration/RLS et vérifier les droits anon, authenticated et admin.
5. Installer le parcours de commande sans stock et tester une commande, une annulation et les notifications sans mouvement de stock.
6. Importer les données métier par lots depuis une sauvegarde côté client, en respectant les dépendances : catégories, sous-catégories, produits, marques, tarifs, promotions, publicités, commandes et annuaire clients.
7. Comparer les nombres de lignes source/cible et contrôler les relations et montants.
8. Créer le compte administrateur cible et tester le tableau de bord.
9. Seulement après validation, changer la configuration frontend vers le projet cible, déployer la fonction serveur et connecter Netlify.

## État à cette date
- Dump SQL reçu et analysé statiquement.
- Aucun changement appliqué au projet Supabase source ou cible.
- Aucune donnée métier importée.
- Aucune fonction Edge déployée.
- Aucun changement de configuration frontend.
- Aucun déploiement Netlify effectué.

## Limite du document
Le texte transmis se termine par « PostgreSQL database dump complete », mais il s'agit d'un dump de structure publique : il ne contient pas les lignes de données métier et ne suffit pas à lui seul à restaurer les 1 344 produits, commandes et autres enregistrements. Les données devront être importées séparément depuis une sauvegarde locale, sans déposer de fichier client dans GitHub.
