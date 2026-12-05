# Déploiement Cloudflare Pages — Rmi-Dist Fond Rose Doré

## État
Cette branche est une branche de préparation et ne doit pas être publiée tant que le front-end du ZIP validé n'a pas été synchronisé intégralement.

- Branche : `rmi-dist-fond-rose-dore`
- Projet Supabase existant : `hzosrdvaajjfenbzjxhg`
- La base actuelle doit être conservée. Ne pas exécuter `schema.sql` ni réinitialiser les tables.
- La fonction Supabase `create-order` active est en version 9.
- Le ZIP statique contient 30 fichiers (HTML, JS, CSS et images) ; les sources TypeScript Supabase ne doivent pas être envoyées comme fichiers statiques Cloudflare Pages.

## Synchronisation encore nécessaire
Copier à la racine du dépôt, depuis le ZIP statique validé :
- `index.html`
- `app.js`
- `styles.css`
- `conditions-generales.html`
- le dossier `assets/` complet.

Vérifier les chemins des images et les appels Supabase avant tout déploiement. Le contenu de l'archive est le front-end de référence ; ne pas mélanger ses fichiers avec les anciens fichiers de la branche.

## Configuration Cloudflare Pages
- Framework preset : None
- Build command : laisser vide
- Build output directory : `/` (racine du dépôt)
- Root directory : `/`
- Ne pas lancer de migration SQL lors du déploiement statique.

Le fichier `_headers` de cette branche applique des en-têtes de sécurité de base et évite de mettre en cache les fichiers HTML/JS/CSS pendant les tests.

## Contrôles obligatoires avant publication
1. Page d'accueil, navigation et images.
2. Lecture du catalogue et des catégories depuis Supabase.
3. Panier, calculs et frais de livraison.
4. Création d'une commande de test contrôlée, puis vérification de son enregistrement et du stock.
5. Connexion client et espace d'administration.
6. Factures, statuts de paiement et commandes.
7. Vérifier qu'aucune clé `service_role` n'est présente dans les fichiers publics.
8. Ne fusionner dans `main` et ne publier qu'après validation de tous les tests.

## Limite actuelle
La synchronisation des fichiers du ZIP n'a pas été réalisée dans cette opération : le contenu binaire des images et les fichiers sources locaux ne sont pas directement transférables depuis cette session vers le connecteur GitHub. Le ZIP reste disponible séparément pour le transfert complet.
