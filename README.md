# ECO5063-APP — V1 de test

Ne pas utiliser de véritables renseignements étudiants. Les codes ASTRO sont publics et prévisibles. Aucun compte réel ne doit utiliser ces mots de passe.

## Installation
1. Authentication : activer e-mail/mot de passe. Dans Paramètres > Domaines autorisés, ajouter `dlagroisphd.github.io`.
2. Firestore : publier le contenu de `firestore.rules` dans Règles.
3. Dans Authentication > Utilisateurs, ajouter votre compte tuteur (courriel et mot de passe personnel). Copier son UID. Dans Firestore créer la collection `admins`, document ID = cet UID, champ `role` (string) = `tuteur`.
4. Dans Firestore créer `settings/current` : champs numériques `total` = 12 et `session` = 1. Créer `teams/1`, `teams/2`, `teams/3` avec chacun deux champs numériques `count` = 0 et `credits` = 3.
5. Créer un premier compte fictif dans Authentication : email `astro-01@example.invalid`, mot de passe `ASTRO-01-test`. Copier son UID et créer dans Firestore `allowed/<UID>` avec champ booléen `test` = true. Répéter pour 02 à 12 lorsque le premier test fonctionne. Les comptes sont créés manuellement pour éviter de publier des identifiants administrateur ou d'autoriser des inscriptions arbitraires.
6. Déposer les fichiers à la racine du dépôt GitHub. Settings > Pages > Deploy from a branch > main > / (root) > Save.
7. Ouvrir https://dlagroisphd.github.io/ECO5063-APP/ et saisir ASTRO-01. Ouvrir admin.html dans un autre navigateur ou une fenêtre privée (les onglets ordinaires partagent la session Firebase).

## Tests
Inscrire quatre comptes au panneau 1, vérifier qu'un cinquième est refusé. Vérifier le tableau de bord et le changement de séance. Le tuteur peut déplacer un membre même vers une équipe pleine (dérogation). La modification du nombre de places n'expulse personne et ne crée pas de comptes. Les crédits sont seulement affichés en V1.

## Limites
SDK et règles non testés sur le projet réel. Aucun déploiement effectué. Pas de PDF ni d'archives ni de réinitialisation automatique en V1. Avant production : remplacer le mécanisme de codes de test, vérifier les règles avec émulateur et les exigences de confidentialité institutionnelles. Ne jamais publier de clé de compte de service.
