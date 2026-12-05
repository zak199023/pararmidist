# Rmi-Dist V8 PRO — état réel Supabase (audit du 5 décembre 2026)

## Connexions vérifiées
- Le connecteur GitHub est opérationnel sur `zak199023/pararmidist`.
- Le connecteur Supabase est opérationnel.
- Aucun secret, mot de passe ou clé privée n'est stocké dans ce dépôt.

## Projets Supabase détectés
| Référence | Nom | État | Décision |
|---|---|---|---|
| `hzosrdvaajjfenbzjxhg` | ancien projet ParaRmi-Dist | ACTIVE_HEALTHY | Source existante à préserver |
| `mtvejafjdxitkcwfswux` | integration-rmidist-premium | ACTIVE_HEALTHY | Cible envisagée, mais base actuellement vide |
| `jenftvigapykiqxebxza` | rmidist | INACTIVE | Projet en pause, ne pas utiliser sans décision |

## Constat sur la base source
Les tables historiques consultées comprennent notamment :
- `products` : 1 344 lignes
- `categories` : 8 lignes
- `subcategories` : 61 lignes
- `orders` : 4 lignes
- `profiles` : 1 ligne
- `shipping_rates` : 13 lignes
- `promotion_settings` : 1 ligne

Les tables sources ont RLS activé. Les politiques distinguent lecture publique des produits publiés, accès client à ses propres commandes/profil et accès administrateur.

## Constat sur la cible
Le projet `mtvejafjdxitkcwfswux` est actif, mais l'API de métadonnées Supabase ne retourne actuellement aucune table dans les schémas `public` et `private`. Il ne contient également aucune migration enregistrée ni Edge Function déployée. Les contrôles Supabase disponibles ont répondu sans anomalie signalée, mais cela ne signifie pas que le schéma applicatif existe.

## Mesures de sécurité
1. Ne pas remplacer la configuration frontend par la référence de la cible vide.
2. Ne pas lancer la migration incrémentale des catégories sur une base vide : elle exige déjà `categories`, `subcategories` et `products`.
3. Ne pas supprimer, mettre en pause ou réinitialiser le projet source.
4. Ne pas recopier les tables historiques de stock ni les données clients/commandes sans plan de migration et validation.
5. Ne jamais exposer une clé `service_role` dans le navigateur.
6. Conserver les fichiers Storage existants de la cible ; ne pas restaurer les schémas gérés par Supabase depuis un dump ancien.

## Prochaine séquence requise avant bascule
1. Produire une migration de base complète à partir du schéma réel de la source (tables, contraintes, fonctions, déclencheurs, RLS, politiques, vues et séquences).
2. Préparer une migration de données contrôlée, en préservant les UUID et relations, avec vérification des comptages et des références.
3. Recréer/vérifier le profil administrateur et le flux Auth sans copier aveuglément les empreintes de mot de passe ou les secrets JWT.
4. Déployer et tester les Edge Functions, notamment `create-order`, après vérification des secrets et de l'authentification.
5. Exécuter les tests de lecture publique, connexion admin, import CSV, création de commande, RLS et catégories.
6. Seulement après validation, modifier l'URL/clé publique frontend et préparer Netlify.

## Portée de cet audit
Cet audit a été réalisé en lecture seule sur les bases. Aucune migration, modification de données, modification Auth, déploiement de fonction ou bascule frontend n'a été exécuté.
