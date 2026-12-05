# Rmi-Dist — version V8 PRO (préparation Netlify)

Boutique en ligne Rmi-Dist, spécialisée dans la beauté, la santé et le bien-être au Maroc. Le frontend est constitué de fichiers HTML, CSS et JavaScript. Supabase fournit le catalogue, les comptes clients et les commandes.

## Hébergement

Le dépôt est préparé pour un hébergement statique sur Netlify :
- fichier d'entrée : `index.html` à la racine ;
- ressources principales : `app.js`, `styles.css` et `assets/` ;
- configuration : `netlify.toml`, avec publication du répertoire racine ;
- les fonctions serveur de commande restent des fonctions Supabase Edge dans `supabase/functions/` et ne sont pas des Netlify Functions.

Aucun déploiement Netlify n'a été effectué par cette préparation. La connexion GitHub, le site Netlify, le domaine, les variables et le déploiement de production doivent être vérifiés dans le compte Netlify avant publication.

## Fonctionnalités V8 préparées

- Catalogue et filtres connectés aux catégories et sous-catégories Supabase.
- Chargement paginé du catalogue public et de l'administration : les produits ne sont plus limités aux 1 000 premières lignes. Les commandes sont également chargées par pages pour alimenter l'historique et le fichier clients.
- Fichier clients alimenté par les profils Supabase disponibles et les commandes, avec regroupement par téléphone puis e-mail ; si `profiles` est indisponible, l'administration conserve les clients issus des commandes. Aucun appel à une table `customers` non confirmée dans l'ancien schéma. Les comptes Auth restent gérés séparément.
- Administration hiérarchique des catégories principales et sous-catégories.
- Suppression des catégories principales bloquée ; désactivation disponible pour les masquer sans perdre les données.
- Prix de vente facultatif uniquement lors de la modification d'un produit existant : champ vide = conservation du prix actuel. Un prix reste obligatoire à la création.
- Import CSV conservant le contrôle du prix et acceptant une sous-catégorie facultative.
- Vente directe sans contrôle, réservation ni décrémentation de stock dans le nouveau flux de commande.
- Acceptation des conditions de commande enregistrée avec horodatage.
- Frais de livraison recalculés côté serveur à partir de `shipping_rates`.
- Paiement à la livraison disponible ; CMI reste désactivé tant que l'intégration officielle n'est pas configurée.

## Données et sécurité

Les modifications de cette branche sont préparées pour préserver les données existantes. La migration de catégories `supabase/migrations/20261205_category_admin_two_table_model.sql` est additive et ne supprime aucune ligne. Elle n'a pas été exécutée sur la base distante.

La migration `supabase/migrations/20261203_order_terms_acceptance.sql` ajoute les colonnes d'acceptation des conditions aux commandes. Vérifier son état sur le projet cible avant d'envisager son application.

La configuration JavaScript pointe encore vers l'ancien projet Supabase `hzosrdvaajjfenbzjxhg`. Le projet cible communiqué est `mtvejafjdxitkcwfswux`. Ne remplacer l'URL et la clé publique qu'après vérification du schéma, des politiques RLS, des fonctions et des données sur le nouveau projet. Ne jamais placer une clé `service_role` dans le navigateur.

## Vérification du nouveau projet Supabase

Le script `supabase/diagnostics/20261205_target_preflight.sql` est un diagnostic en lecture seule : il liste les colonnes, l'état RLS, les politiques, les déclencheurs et les nombres de lignes des tables utiles. Il ne modifie aucune donnée ni aucun objet. L'exécuter sur le nouveau projet cible avant de préparer une migration ou de changer la configuration du frontend.

## Fonction de commande

La fonction Edge est située dans `supabase/functions/create-order/index.ts`. Elle valide les coordonnées, les conditions, les produits publiés, les prix et les frais de livraison, puis enregistre une commande avec un statut initial `pending`.

Ordre recommandé après validation de la base cible :
1. Vérifier les migrations nécessaires et les politiques RLS.
2. Configurer le frontend avec l'URL et la clé publishable du projet Supabase cible.
3. Déployer la fonction Edge `create-order` sur le projet cible.
4. Déployer le frontend sur un environnement de prévisualisation Netlify.
5. Tester les parcours catalogue, compte, panier, commande et administration.
6. Publier en production seulement après validation complète.

## Paiement CMI

CMI reste désactivé. Ne pas activer le paiement bancaire avant réception et validation de la documentation officielle, des identifiants marchands et du protocole de signature.

## Coordonnées

Rmi-Dist · Casablanca, Maroc · WhatsApp : 0660622369 · pararmidist@gmail.com
