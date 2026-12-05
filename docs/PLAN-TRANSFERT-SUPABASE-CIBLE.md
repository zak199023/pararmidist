# Rmi-Dist — plan de transfert Supabase vers le projet cible

Date de vérification : 2026-12-05

## Projets confirmés
- Source historique : `hzosrdvaajjfenbzjxhg` (à conserver intacte).
- Cible validée par le propriétaire : `mtvejafjdxitkcwfswux` (`integration-rmidist-premium`).
- La cible est active mais ne contient actuellement aucune table publique, migration enregistrée ni Edge Function.

## Inventaire source vérifié (lecture seule)
- `products` : 1 344 lignes
- `categories` : 8 lignes
- `subcategories` : 61 lignes
- `orders` : 4 lignes
- `profiles` : 1 ligne
- `shipping_rates` : 13 lignes
- `promotion_settings` : 1 ligne
- `advertisements` : 6 lignes
- `brands` : 50 lignes
- `customer_directory` : 3 lignes
- Tables historiques de stock, retours et échanges présentes ; elles ne doivent pas piloter les ventes du nouveau site.

Les comptes Auth, fichiers Storage, définitions complètes des contraintes/index, et le contenu intégral des fonctions/triggers doivent être inventoriés séparément avant migration. Aucune donnée personnelle n'est incluse dans ce document.

## Décisions fonctionnelles
- Ne jamais modifier ni supprimer la base source.
- Boutique en vente directe : aucun contrôle de stock ni mouvement de stock au checkout.
- Conserver les historiques de stock en lecture/archives seulement, sans les utiliser pour autoriser/refuser une commande.
- Administration hiérarchique catégories/sous-catégories.
- Suppression des catégories principales bloquée ; désactivation possible.
- Suppression d'une sous-catégorie bloquée tant qu'un produit y est rattaché.
- Le prix de vente est facultatif uniquement lors de la modification d'un produit existant ; un nouveau produit doit avoir un prix valide.
- Ne jamais mettre une clé `service_role` dans le frontend.

## État technique et risques identifiés
- Le frontend de cette branche référence encore l'URL du projet source. Ne pas le publier en production avant changement contrôlé vers la cible.
- Le code Edge Function `create-order` actuellement dans le dépôt vérifie l'existence/publication des produits, calcule les remises et frais de livraison, et insère la commande sans lire ni décrémenter le stock. Il doit être déployé uniquement après création et validation du schéma cible.
- Les migrations versionnées dans le dépôt ne représentent pas à elles seules l'ensemble des migrations réellement appliquées à la source. Ne pas les rejouer aveuglément sur une base vide ou existante.
- Deux tables du schéma privé source ont RLS désactivé : `private.products_stock_backup_20261128` et `private.function_definition_backup`. Elles ne doivent pas être exposées au frontend. Leur correction sur la source est hors périmètre de ce transfert et nécessite une décision séparée.
- Les migrations de catégories doivent être adaptées/validées sur le schéma cible avant exécution.

## Étapes obligatoires avant le transfert
1. Obtenir un export structure-only complet et fiable de la source (par exemple `supabase db dump --schema-only`), ainsi que l'inventaire Auth/Storage sans secrets.
2. Construire une migration de base cible avec tables, types, contraintes, index, fonctions, triggers et politiques RLS adaptées.
3. Appliquer la structure à la cible et contrôler les politiques et fonctions avec des tests non destructifs.
4. Transférer les données métier dans l'ordre des dépendances en conservant les UUID ; ne pas importer les sauvegardes internes ni les mouvements de stock dans le parcours transactionnel.
5. Traiter Auth séparément : ne pas copier les utilisateurs ou hashes de mot de passe directement sans procédure de migration prise en charge et vérification des clés JWT. Prévoir une réinitialisation de mot de passe si nécessaire.
6. Migrer les objets Storage séparément, sans écraser les buckets/objets existants de la cible.
7. Comparer les nombres de lignes, clés étrangères, échantillons non personnels et résultats de tests.
8. Configurer les secrets de l'Edge Function dans Supabase, déployer la fonction, puis modifier l'URL frontend pour utiliser la cible.
9. Configurer Netlify en déploiement de prévisualisation, tester les parcours client/admin, puis seulement autoriser la production.

## État des opérations
- Audit de métadonnées : effectué en lecture seule.
- Migration distante : non exécutée.
- Transfert de données : non exécuté.
- Déploiement Edge Function : non exécuté.
- Changement du frontend : non exécuté.
- Déploiement Netlify : non exécuté.

## Fichier requis pour débloquer la reconstruction fidèle
Fournir le fichier `ancienne_structure_public.sql` (structure seulement, sans données clients) issu du dossier de sauvegarde. Ne pas transmettre `ancienne_donnees_public.sql`, les mots de passe, les clés API ou la clé `service_role`.
