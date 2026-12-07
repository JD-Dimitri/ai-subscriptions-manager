# AI Subscriptions Manager

> Application PC et mobile (PWA) qui suit la consommation des quotas IA (Claude, ChatGPT, Z.ai, Codex), envoie des alertes à 50/75/90/100 %, conseille un rythme d'utilisation et optimise les prompts pour économiser les quotas.

Fonctionnalités :

1. **Suit la consommation** des quotas IA par compte (Claude, ChatGPT, Z.ai, Codex, ou compte personnalisé).
2. **Lance des alertes** à 50 / 75 / 90 / 100 % du plafond (notification système + vibration + bannière).
3. **Indique le rythme** à tenir jusqu'à la libération du quota (messages/heure, intervalle conseillé, réserve de 10 %).
4. **Recommande le compte** à utiliser maintenant.
5. **Espace Admin protégé** (Comptes, Données, Sécurité) : connexion identifiant + mot de passe avec bouton œil, lien « Mot de passe oublié ? » par code de récupération, session de 30 min, blocage progressif après 5 échecs.
6. **Import de fichiers de prompts** (.txt / .md) depuis l'onglet Prompt ou Admin › Prompts : un seul prompt est chargé dans l'optimiseur ; plusieurs prompts (séparateurs `---`, titres `#`, « Prompt 1 : », ou deux lignes vides) créent un document enregistré dans **Admin › Prompts**, avec score par prompt, « Utiliser », « Copier » et suppression.
7. **Optimise les prompts** : score de précision, éléments manquants (verbe d'action, contexte, format, contraintes, rôle, exemple), termes vagues, formules superflues, questions à regrouper, estimation des tokens, et version restructurée prête à compléter.

## Démarrage

```bash
npm test          # 41 tests unitaires (moteur, authentification, import de prompts)
npm run test:e2e  # parcours navigateur Admin + bibliothèque (Python + Playwright requis)
npm run build     # dist/index.html autonome (fichier unique)
npm run serve     # http://localhost:5173 (PWA + service worker)
```

Mobile : ouvrir l'URL servie (même réseau ou hébergement statique), puis « Ajouter à l'écran d'accueil ».
Termux : `pkg install nodejs && npm run serve`, puis ouvrir `http://localhost:5173` dans le navigateur du téléphone.

## Principes

- **Aucun plafond n'est inventé.** Les plafonds varient selon l'offre et changent souvent : chaque compte reste **À VÉRIFIER** tant que l'utilisateur n'a pas saisi la valeur affichée par la plateforme.
- Statuts : `ACTIF`, `DISPONIBLE`, `HORS LIMITE`, `À VÉRIFIER`.
- Libération affichée au format `REINIT. = JJ/MM/AAAA à HH:mm` (Europe/Paris).
- Fenêtres **glissantes** (ex. 5 h) ou **fixes** (ex. hebdomadaire, ancrée sur une date de reset connue).
- Données stockées localement (localStorage) ; export/import JSON pour passer de PC à mobile.

## Sécurité de l'espace Admin

- Le mot de passe n'est jamais stocké : seule une empreinte PBKDF2-SHA256 (310 000 itérations, sel aléatoire) est conservée sur l'appareil.
- Sans serveur, aucun e-mail de réinitialisation n'est possible : le lien « Mot de passe oublié ? » (`#admin-reset`) demande le **code de récupération** affiché une seule fois à la création. Code perdu : remise à zéro complète (accès + données).
- Il s'agit d'un verrou local contre un accès occasionnel à l'appareil : les données de quotas restent lisibles par quelqu'un qui a un accès technique au navigateur.

## Limites connues

- La saisie de consommation est **manuelle** (+1 / +5 / annuler, ou « Compter l'envoi » depuis l'optimiseur). Les offres grand public (Claude Pro/Max, ChatGPT Plus, Z.ai Coding Plan) n'exposent pas d'API publique de quota.
- Les alertes se déclenchent quand l'application est ouverte ou revient au premier plan (pas de serveur push).
- L'estimation de tokens est heuristique (±20 %).

## Structure

```
index.html            Interface (Quotas, Prompt, Admin › Comptes / Données / Prompts / Sécurité)
src/core.js           Moteur métier pur (UMD : navigateur + Node)
src/auth.js           Authentification locale (PBKDF2-SHA256, code de récupération)
sw.js                 Service worker (hors ligne, clic sur notification)
manifest.webmanifest  Installation PWA
scripts/build.js      Génère dist/index.html autonome
tests/*.test.js       Tests node:test
tests/e2e/            Parcours Playwright
.github/workflows/    CI (Node 18/20/22, build, scan de secrets)
```
