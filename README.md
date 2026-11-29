# Rmi-Dist — boutique e-commerce (environnement de test)

Rmi-Dist est une boutique marocaine dédiée à la beauté, la santé et au bien-être. Ce dépôt contient la version de travail du site et ses intégrations Supabase.

> **Statut : TEST UNIQUEMENT.** Ne pas déployer, publier, fusionner dans `main`, ni activer les commandes réelles sans autorisation explicite.

## Dépôt et environnement

- Dépôt GitHub : `zak199023/pararmidist`
- Branche de travail : `dev/remove-5-percent-banner`
- Projet Supabase : `hzosrdvaajjfenbzjxhg`
- Site de prévisualisation existant : `https://pararmidist.pararmidist.workers.dev/`
- Devise : MAD (DH)
- Langue de l'interface : français

## Identité

- Nom commercial affiché : **Rmi-Dist**
- Signature : **Beauté • Santé • Bien-être**
- Univers visuel : bordeaux, rose poudré et blanc
- Ne pas réintroduire l'ancien nom ParaRmi-Dist dans l'interface.
- Pas de bannière générale de réduction de 5 % sur la page d'accueil.

## Catalogue et prix

La base contient 1 344 produits, 8 catégories et 61 sous-catégories. Les stocks actuels sont des valeurs de test : ne pas les réinitialiser ni les modifier sans accord.

Deux modes de prix sont prévus pour chaque produit, y compris les offres de la semaine :

1. **Automatique** : saisir le prix barré vérifié sur `parauniversdiscount.ma`. Le prix Rmi-Dist est calculé à 62 % du prix de référence (réduction de 38 %).
2. **Manuel** : l'administrateur saisit directement le prix de vente Rmi-Dist.

La base applique désormais cette formule côté serveur pour les produits en mode automatique. Aucun prix de catalogue n'a été converti automatiquement : les 1 344 produits restent en mode manuel tant que l'administrateur ne renseigne pas une référence vérifiée.

## Fournisseur exclusif des promotions et offres

Les produits affichés dans « Nos offres de la semaine » ou dans les promotions doivent être vérifiés sur **LACDP.MA**.

- La fiche fournisseur est enregistrée dans `products.source_url`.
- `products.lacdp_verified` indique qu'un administrateur a vérifié la correspondance du produit.
- La base refuse les offres/promotions sans URL HTTPS LACDP.MA et validation.
- Le catalogue n'est pas limité à ce fournisseur : cette règle concerne uniquement les offres et promotions.
- À la dernière vérification, un seul produit est marqué comme vérifié : CeraVe Oil Control Gel-Crème Hydratant 52 ml. Il reste non publié.
- Les produits sans preuve LACDP.MA ont été retirés de la sélection « offres de la semaine » sans être supprimés du catalogue.

Ne jamais considérer une URL d'un autre revendeur comme preuve LACDP.MA et ne jamais inventer de lien fournisseur.

## Livraison

Tarifs actuellement enregistrés dans `public.shipping_rates` :

| Ville | Frais |
|---|---:|
| Casablanca | Gratuit |
| Agadir | 45 DH |
| El Jadida | 30 DH |
| Fès | 35 DH |
| Kénitra | 30 DH |
| Marrakech | 35 DH |
| Meknès | 35 DH |
| Mohammedia | 20 DH |
| Oujda | 50 DH |
| Rabat | 25 DH |
| Salé | 25 DH |
| Settat | 30 DH |
| Tanger | 40 DH |

La base conserve ces 13 tarifs. Le tarif par défaut des villes non configurées doit rester 50 DH. Les quartiers de Casablanca sont sélectionnés dans le formulaire de commande.

## Fonctions déjà présentes dans le code

- Catalogue, recherche, catégories, tri et détails produit.
- Affichage du format/quantité lorsqu'il est détectable dans le nom ou la description.
- Panier : ajout, quantité, suppression et calcul du total.
- Formulaire de commande et appel de la fonction Edge `create-order`.
- Comptes clients et authentification Supabase.
- Administration : commandes, clients, produits, campagnes, annonces et rapports.
- Import CSV avec validation, prix automatique ou manuel et traitement par lots.
- Gestion des stocks affichée sur les produits (disponible, stock faible, rupture).
- Génération/impression de bons de commande et factures depuis l'administration.

Les modules stock avancé, retours/échanges, paramétrage complet des livraisons et certaines actions d'administration doivent encore faire l'objet de tests fonctionnels approfondis avant lancement.

## Supabase

Les tables principales incluent notamment :

- `products`, `categories`, `subcategories`
- `orders`, `customers`, `profiles`
- `shipping_rates`, `promotion_settings`, `advertisements`
- `stock_movements`, `order_returns`, `product_exchanges`, `stock_losses`

Les tables publiques contrôlées sont protégées par RLS. Les rôles applicatifs sont `admin` et `customer`. Ne jamais exposer une clé `service_role` dans le navigateur.

### Migrations

Les migrations versionnées se trouvent dans `supabase/migrations/`. Les migrations `20261129135000_lacdp_offer_eligibility_and_price_rule.sql` et `20261129141000_fix_lacdp_url_validation_and_search_path.sql` ajoutent puis renforcent la validation LACDP.MA, la règle de prix automatique côté base et la configuration sûre du search_path.

Ne pas rejouer les anciennes migrations sur une base déjà migrée. Vérifier l'état réel du projet Supabase avant toute opération.

### Fonctions Edge

- `create-order` : traitement serveur des commandes.
- `cmi-create-payment` : préparation technique uniquement. Le paiement CMI reste désactivé tant que les informations et le contrat marchand ne sont pas validés.

## Informations de facturation Rmi-Distribution

Rmi-Distribution  
2, rue Essanawbar, ex-Pelgnac, 20500 Casablanca, Maroc  
RC : 469731 – Casablanca  
ICE : 002595243000075  
SARL au capital de 100 000 DH  
Contact : Adil Mouniri — +212 660-622369

Ne pas inventer l'identifiant fiscal (IF), la taxe professionnelle (TP) ni un taux de TVA non communiqué. Sur les bons de commande, afficher uniquement « Rmi-Dist ».

## Tests connus et limites

- Le panier a été testé : ajout, augmentation/diminution de quantité, suppression et récapitulatif.
- L'ouverture du formulaire de commande a été testée.
- La fonction SQL sécurisée de commande a été testée dans une transaction annulée : aucune commande ni mouvement de stock n'a été conservé.
- Le bouton final « Confirmer ma commande » n'a pas été cliqué dans le navigateur afin d'éviter de créer une vraie commande.
- L'activation de la protection contre les mots de passe compromis Supabase reste à faire dans les paramètres Auth.

## Règle de publication

Aucune publication, aucun déploiement Cloudflare/Netlify et aucune fusion dans `main` sans accord explicite. Terminer les tests des boutons, commandes, stock, retours, facturation, livraison et sécurité avant lancement.
