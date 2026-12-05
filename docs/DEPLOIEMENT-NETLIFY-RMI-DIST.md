# Déploiement Netlify — Rmi-Dist V8 PRO

## Branche à connecter
Dépôt GitHub : `zak199023/pararmidist`

Branche de validation : `rmi-dist-v8-pro-category-admin`

Ne pas connecter la branche `main` pour le premier déploiement de contrôle.

## Paramètres Netlify
- Framework preset : `Other` (site HTML/CSS/JavaScript statique)
- Build command : laisser vide
- Publish directory : `.`
- Base directory : laisser vide
- Fichier de configuration : `netlify.toml` (déjà présent dans le dépôt, publication de la racine)

Nom de site suggéré : `rmi-dist` (si le nom est disponible).

## Étapes
1. Ouvrir le tableau de bord Netlify.
2. Choisir **Add new project** puis **Import an existing project**.
3. Connecter GitHub si nécessaire et autoriser le dépôt `zak199023/pararmidist`.
4. Choisir la branche `rmi-dist-v8-pro-category-admin`.
5. Vérifier les paramètres ci-dessus puis lancer le premier déploiement.
6. Ouvrir l'URL Netlify et tester le catalogue, la recherche, le panier, la création de compte et le parcours de commande.
7. Ne basculer le déploiement de production qu'après validation du compte administrateur et des tests.

## Configuration déjà présente dans le code
Le fichier `app.js` de cette branche utilise le projet Supabase cible `mtvejafjdxitkcwfswux) et sa clé publishable. La fonction Edge `create-order` est active sur ce projet.

Aucune clé `service_role`, aucun mot de passe ni aucun secret serveur ne doit être ajouté à Netlify ou au code public.

## État
Le fichier `netlify.toml` est prêt, mais aucun site Netlify n'a été créé ni déployé depuis cette session : le compte Netlify n'est pas accessible par les outils connectés ici. La connexion GitHub/Netlify et le premier déploiement doivent être effectués depuis le tableau de bord Netlify.
