# Rmi-Dist — préparation de la version V8

Boutique en ligne Rmi-Dist, spécialisée dans la beauté, la santé et le bien-être au Maroc. Le site utilise HTML, CSS et JavaScript, avec Supabase pour le catalogue, les comptes clients et les commandes.

## État de cette version

Les corrections sont préparées sur la branche `rmi-dist-v8-integration`. **Cette branche n'est pas encore publiée sur le Worker Cloudflare de production.** Le déploiement doit attendre la vérification de la configuration réelle du Worker afin de ne pas remplacer un service existant à l'aveugle.

## Corrections préparées

- Les filtres de catalogue utilisent les familles de catégories enregistrées dans `public.categories` et les identifiants de catégorie des produits.
- Les produits ayant plusieurs libellés historiques séparés par `|` restent compatibles avec les filtres.
- Le tri « À découvrir » donne la priorité aux produits marqués comme vedettes.
- La bannière annonçant une remise générale de 5 % a été retirée.
- La campagne générale Supabase reste inactive par défaut (`active = false`). Aucun rabais général ne doit être activé automatiquement.
- Le formulaire de commande exige l'acceptation des conditions de commande.
- Le paiement CMI est désactivé dans le formulaire tant que l'intégration officielle n'est pas configurée. Le paiement à la livraison reste disponible.
- Le récapitulatif estime les frais selon la ville, à partir de `public.shipping_rates`.
- La fonction serveur préparée recalcule les prix et les frais, enregistre le numéro de commande et conserve l'état initial `pending`.
- La règle de vente directe existante est conservée : aucune quantité de stock artificielle n'est imposée par le nouveau point d'entrée de commande.

## Données et protection

Aucune commande, aucun produit, aucun prix, aucune photo, aucun compte client et aucun profil existant n'a été supprimé ou réimporté.

État vérifié après l'ajout des champs d'acceptation :
- Produits : 1 344
- Commandes : 3
- Clients : 2
- Profils : 1

La migration `supabase/migrations/20261203_order_terms_acceptance.sql` ajoute uniquement :
- `orders.terms_accepted` (booléen, valeur par défaut `false` pour les anciennes commandes) ;
- `orders.terms_accepted_at` (date/heure d'acceptation, vide pour les anciennes commandes).

Les colonnes ne réécrivent pas les anciennes commandes. Les nouvelles commandes enregistrées par la fonction préparée portent `terms_accepted = true` et l'heure correspondante.

La clé publique Supabase peut être utilisée dans le navigateur. **Ne jamais exposer la clé `service_role` dans les fichiers HTML ou JavaScript.**

## Prix et livraison

- Le prix normal et les prix promotionnels individuels proviennent de `public.products`.
- Un prix promotionnel individuel n'est utilisé que s'il est positif et inférieur au prix normal.
- La campagne générale reste inactive par défaut.
- Casablanca : livraison gratuite, conformément à la règle actuellement enregistrée.
- Autres villes : tarif actif correspondant dans `public.shipping_rates`.
- Ville non répertoriée : tarif standard de 50 DH, conformément au comportement de secours de la logique de livraison existante.

Le serveur recalcule toujours le total final. L'estimation affichée dans le navigateur n'est pas la source de vérité.

## Fonctions de commande

La fonction mise à jour se trouve dans `supabase/functions/create-order/index.ts`. Elle :
- valide les coordonnées obligatoires et l'acceptation des conditions ;
- vérifie que les produits du panier existent et sont publiés ;
- recharge les prix depuis Supabase ;
- calcule les promotions individuelles et les éventuelles campagnes actives ;
- calcule les frais de livraison depuis `shipping_rates` ;
- enregistre la référence de commande, les lignes, les montants et le statut initial `pending` ;
- associe la commande au compte client si une session valide est fournie ;
- n'expose jamais la clé administrative au navigateur.

La fonction doit être déployée **après** la publication du nouveau formulaire, car l'ancien formulaire ne transmettait pas encore l'acceptation des conditions. Ne pas remplacer la fonction de production avant d'avoir planifié cet ordre de déploiement.

## Ordre de publication à respecter

1. Vérifier dans Cloudflare la configuration actuelle du Worker `pararmidist`, son point d'entrée et son dossier d'assets.
2. Préparer et vérifier la configuration Wrangler correspondant exactement à ce Worker.
3. Publier les fichiers HTML/CSS/JavaScript et les assets.
4. Déployer ensuite la fonction Supabase `create-order` mise à jour.
5. Tester immédiatement une commande COD réelle contrôlée, vérifier la référence, les frais de livraison et les champs d'acceptation.
6. Vérifier l'administration, le compte client, le panier, les filtres et l'affichage mobile.

Ne pas redéployer sur Netlify : l'hébergement actuel à conserver est Cloudflare Workers. Aucun déploiement de production n'est déclaré effectué par ce dépôt à ce stade.

## Paiement CMI

CMI reste désactivé. Ne pas activer de paiement bancaire tant que le contrat marchand, les identifiants et la documentation officielle ne sont pas disponibles et vérifiés.

## Coordonnées

Rmi-Dist · 2, rue Essanawbar, 20500 Casablanca, Maroc · +212 660-622369 · pararmidist@gmail.com · devise MAD.
