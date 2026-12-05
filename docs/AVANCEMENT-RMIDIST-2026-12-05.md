# Avancement Rmi-Dist V8 PRO — 5 décembre 2026

## Changements préparés dans la branche `rmi-dist-v8-pro-category-admin`

### 1. Schéma Supabase cible
- `supabase/bootstrap/001-rmidist-core-schema.sql` : préparation d'un schéma de départ pour le projet cible vide.
- `supabase/bootstrap/README.md` : ordre d'installation et tests obligatoires.
- Le bootstrap comprend les tables du catalogue, commandes, profils, clients, promotions, livraisons, marques et publicités.
- Les historiques stock/retours/échanges sont conservés comme données d'audit, mais aucun trigger de stock n'est créé.
- La fonction d'administration privée et les politiques RLS sont définies dans le bootstrap.
- Le script refuse de s'exécuter si des tables existent déjà dans le schéma public.

### 2. Prix boutique
- `app.js` affiche désormais le prix de référence barré et le pourcentage calculé pour les produits en mode de prix automatique.
- La remise de campagne active (ex. 5 %) est affichée séparément comme remise supplémentaire au panier.
- La validation du prix dans le formulaire administrateur a été relue : lors de la modification d'un produit existant, un champ vide conserve le prix enregistré ; pour une création, un prix valide reste requis.

### 3. Vérifications de lecture
- Le projet cible `mtvejafjdxitkcwfswux` a été vérifié vide dans les schémas publics/privés au dernier contrôle.
- Les contrôles de sécurité et de performance Supabase n'ont renvoyé aucun avis sur cette base vide. Cela ne valide pas encore le bootstrap.
- Le code Edge Function `create-order` a été relu : il ne lit pas le stock, ne le décrémente pas et n'insère aucun mouvement de stock.

## Ce qui n'a PAS été fait
- Le SQL bootstrap n'a pas été exécuté.
- Aucune table n'a été créée dans le projet cible.
- Aucune donnée produit, commande ou client n'a été transférée.
- Aucun compte Auth n'a été copié ou créé.
- Aucune fonction Edge n'a été déployée.
- Le frontend pointe toujours vers l'ancienne URL Supabase ; il n'a pas été basculé.
- Aucun site Netlify n'a été créé ni déployé.
- Aucun test de bout en bout navigateur n'a été effectué.

## Prochaine séquence technique
1. Valider statiquement et exécuter les tests SQL du bootstrap dans un environnement de test.
2. Appliquer le schéma sur le projet cible uniquement, puis vérifier les tables et RLS.
3. Préparer le transfert des données depuis les sauvegardes locales, en excluant les secrets et en protégeant les données personnelles.
4. Créer l'administrateur cible et tester les permissions.
5. Déployer la fonction de commande, puis exécuter les tests commande/annulation sans stock.
6. Basculer le frontend vers la nouvelle base après validation.
7. Créer et vérifier le site Netlify.

La base source doit rester intacte pendant toute cette séquence.
