# Rmi-Dist — intégration de la version Fond Rose Doré

## État de cette branche

Branche de travail : `rmi-dist-fond-rose-dore`.

Cette branche contient l'adaptation de la fonction Edge `create-order` au schéma Supabase déjà utilisé par Rmi-Dist. La branche `main` et le site public ne sont pas remplacés par cette opération.

## Connexion Supabase existante

Projet : `hzosrdvaajjfenbzjxhg`.

Les tables existantes utilisées par la boutique sont conservées : `products`, `categories`, `subcategories`, `orders`, `profiles`, `customers`, `customer_directory`, `promotion_settings`, `shipping_rates` et `stock_movements`.

Aucune migration de réinitialisation n'est requise pour le branchement effectué ici. Ne pas rejouer le fichier `schema.sql` ni toutes les migrations sur la base déjà utilisée.

## Fonction de commande

La fonction `supabase/functions/create-order/index.ts` a été adaptée pour :
- vérifier l'acceptation des CGV ;
- recharger les prix et la disponibilité depuis `products` côté serveur ;
- appliquer le calcul présent dans la version Fond Rose Doré : prix catalogue +10 %, puis remise de 15 % ;
- prendre le tarif de livraison actif dans `shipping_rates`, avec 50 DH pour une ville non listée ;
- respecter les contraintes de cohérence des montants de `orders` ;
- enregistrer la référence de commande ;
- réserver le stock via `stock_movements`, dont le déclencheur met à jour `products.stock` ;
- s'appuyer sur le mécanisme existant de restitution du stock lors de l'annulation.

Le moyen de paiement reste le paiement à la livraison. Le point d'entrée CMI reste désactivé tant que les accès marchand et le protocole officiel ne sont pas configurés.

## À terminer avant publication du nouveau site

Les fichiers de présentation et les images du paquet `Rmi-Dist-Fond-Rose-Dore-Anime.zip` doivent encore être synchronisés intégralement dans le dépôt. Ne pas déployer cette branche comme site public avant cette synchronisation et les tests du parcours client et de l'administration.
