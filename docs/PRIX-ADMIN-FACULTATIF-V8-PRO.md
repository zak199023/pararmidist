# Rmi-Dist V8 PRO — champ de prix facultatif dans l'administration

## Objet

Cette modification concerne uniquement le champ **Prix de vente (MAD)** du formulaire d'administration des produits.

- Lorsqu'un produit existant est modifié, laisser le champ vide conserve le prix actuellement enregistré.
- Il reste possible de saisir un nouveau prix pour remplacer le prix actuel.
- Lors de la création d'un nouveau produit, un prix de vente valide reste nécessaire. Un produit sans prix ne peut pas être vendu correctement.

## Intégrité de la base

Aucune migration SQL n'est nécessaire pour ce correctif.

La colonne `public.products.price` reste obligatoire dans la base de données. Elle n'est pas rendue nullable et aucune règle de validation du checkout n'est supprimée.

L'import CSV conserve également son contrôle du prix. Le changement est limité au formulaire d'administration, conformément au périmètre demandé.

## Fonctionnalités laissées intactes

- Vente directe : aucun stock n'est vérifié, réservé ou décrémenté par le flux de commande V8.
- Les prix promotionnels continuent d'être contrôlés par rapport au prix de vente.
- Aucun réglage de campagne, de livraison, de paiement ou de compte administrateur n'est modifié.
- Aucune donnée existante n'est modifiée par cette branche.

## Configuration Supabase avant toute mise en service

Les fichiers JavaScript de cette branche héritent encore de la configuration de l'ancien projet Supabase `hzosrdvaajjfenbzjxhg`. Le projet cible indiqué pour la migration est `mtvejafjdxitkcwfswux`.

La configuration du navigateur ne doit être remplacée qu'après récupération de la clé **publishable** correspondant au nouveau projet et vérification des paramètres. Ne jamais placer une clé `service_role` dans le code du navigateur.

En conséquence, cette branche et son aperçu éventuel ne doivent pas être considérés comme une version prête à recevoir de vraies commandes. Aucun déploiement de production ni aucune opération sur Supabase n'est inclus dans cette PR.

## Dépendance GitHub

Cette branche est basée sur `rmi-dist-v8-integration` et constitue une demande de modification complémentaire à la PR n° 8. Elle doit être examinée après la validation de cette branche V8.

## Vérifications à effectuer

- Modifier un produit existant en laissant le prix vide : le prix stocké doit rester identique.
- Modifier un produit existant avec un nouveau prix : le nouveau prix doit être enregistré.
- Créer un nouveau produit sans prix : l'administration doit refuser l'enregistrement et expliquer pourquoi.
- Vérifier que les paramètres de campagne, le CSV, les catégories et le parcours de commande restent inchangés.
