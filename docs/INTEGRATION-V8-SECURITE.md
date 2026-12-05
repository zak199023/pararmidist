# Rmi-Dist — préparation d’intégration V8

## Périmètre

Les corrections sont préparées sur les branches de travail V8. La branche `main`, la base Supabase distante et le site de production ne sont pas modifiés par cette documentation.

## Vérifications de la base historique

Les vérifications documentées sur l'ancienne base ont indiqué :
- produits : 1 344 ;
- catégories : 8 ;
- sous-catégories : 61 ;
- marques : 50 ;
- commandes : 3 à la date du contrôle ;
- clients : 2 ;
- profils : 1.

Ces nombres sont un relevé historique, pas une preuve de l'état actuel du nouveau projet. Avant toute migration ou import, refaire un inventaire sur la base source et la base cible, puis conserver une sauvegarde vérifiée.

Ajustements de compatibilité documentés :
- `products.subcategory_id` accepte les valeurs NULL ;
- `orders.discount_rate` existe avec une valeur par défaut de 0.

La promotion générale doit rester inactive tant que sa configuration n'a pas été validée explicitement.

## Éléments à contrôler avant publication

- Ne pas exécuter une migration qui active une remise générale non demandée.
- Ne pas remplacer la fonction Edge `create-order` sans comparer ses champs et son calcul des prix à la base cible.
- Le modèle de catégories utilisé est composé de deux tables : `categories` et `subcategories`, reliées par `subcategories.category_id`. Ne pas appliquer une migration qui suppose `categories.parent_id`.
- Vérifier que toute fonctionnalité facultative dépendant d'une table absente est désactivée ou accompagnée d'une migration contrôlée.
- La configuration du frontend pointe encore vers l'ancien projet Supabase `hzosrdvaajjfenbzjxhg`. Le projet cible communiqué est `mtvejafjdxitkcwfswux`.

## Hébergement Netlify

Le dépôt contient une configuration Netlify pour publier le frontend statique depuis la racine (`index.html`, `app.js`, `styles.css`, `assets/`). Les fonctions Edge Supabase restent sous `supabase/functions/` et doivent être déployées séparément sur Supabase.

Aucun déploiement Netlify n'a été lancé. Vérifier dans le compte Netlify le dépôt connecté, la branche de production, le répertoire publié, le domaine et les variables de configuration avant toute publication. Ne pas considérer une simple validation GitHub comme un déploiement réussi.

## Sécurité et préservation des données

- Ne jamais exposer une clé Supabase `service_role` dans le navigateur.
- Ne pas supprimer l'ancien projet Supabase.
- Ne pas importer les données clients/commandes tant que la sauvegarde, les contraintes, les identifiants Auth et les politiques RLS n'ont pas été validés.
- Contrôler les nombres de lignes et les relations avant/après chaque migration.
- La migration des catégories V8 PRO n'a pas été exécutée sur la base distante.

## Étapes de validation

1. Vérifier le schéma et les données du projet Supabase cible.
2. Appliquer les migrations nécessaires uniquement après comparaison et sauvegarde.
3. Configurer le frontend avec l'URL et la clé publishable du projet cible.
4. Déployer la fonction Edge de commande et vérifier ses secrets serveur.
5. Tester les catégories, l'administration, le CSV, les comptes clients, le panier et les commandes sur une prévisualisation.
6. Publier sur le domaine de production seulement après validation.
