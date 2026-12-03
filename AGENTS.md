# AGENTS.md — AI Subscriptions Manager

Règles pour tout assistant (Claude, ChatGPT, Codex, Z.ai) intervenant sur ce dépôt.

## Avant toute intervention
1. `git fetch && git status` ; vérifier la branche et les divergences avec le dépôt distant.
2. Lire `BILAN_BASCULE_HORS_LIMITE.md` (état et prochaine action).
3. Consulter le dernier résultat GitHub Actions.
4. Ne jamais recommencer une fonctionnalité déjà présente ; comparer avant de modifier.

## Règles de code
- `src/core.js` reste **pur et sans dépendance** (aucun accès DOM/stockage) : toute logique métier y vit et y est testée.
- Toute nouvelle règle métier = un test dans `tests/`.
- **Ne jamais pré-remplir un plafond de quota** ni une date de réinitialisation : valeur saisie par l'utilisateur uniquement.
- Format de date imposé : `REINIT. = JJ/MM/AAAA à HH:mm`, fuseau Europe/Paris.
- Interface en français, mobile d'abord, utilisable hors ligne.
- Authentification : ne jamais stocker un mot de passe ou un code de récupération en clair ; toute modification de `src/auth.js` passe par `tests/auth.test.js` et `npm run test:e2e`.
- Travailler sur une branche `feat/…` puis pull request ; la fusion dans `main` est décidée par le propriétaire.
- Pas de `alert()/confirm()` : confirmations en deux clics dans l'interface.

## Après chaque modification cohérente
- `npm test` et `npm run build` doivent passer localement.
- Aucun secret (clé API, token) dans le dépôt.
- Mettre à jour `BILAN_BASCULE_HORS_LIMITE.md`.
- Commit / push uniquement avec l'autorisation du propriétaire.

## Interdit sans autorisation explicite
Fusion dans `main`, déploiement en production, suppression de données/branches/dépôt, force push, réécriture d'historique, modification de secrets.
