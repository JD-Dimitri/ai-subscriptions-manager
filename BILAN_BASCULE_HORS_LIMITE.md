# BILAN_BASCULE_HORS_LIMITE — AI Subscriptions Manager

_Mis à jour le 03/12/2026 à 08:27 (Europe/Paris)_

| Élément | État |
|---|---|
| Projet | AI Subscriptions Manager (PWA PC/mobile : quotas IA + optimiseur de prompts) |
| Dépôt | https://github.com/JD-Dimitri/ai-subscriptions-manager |
| Branche | `main` (suit `origin/main`) |
| Dernier commit fonctionnel | `569c634` feat: AI Subscriptions Manager v0.1.0 (posé sur `0fe0829` Initial commit GitHub) |
| État Git | Propre, synchronisé avec `origin/main` |
| Environnement | Claude (session cloud) — ACTIF |

## Fonctionnalités réalisées (v0.1.0)
- Comptes multi-fournisseurs (modèles Claude, ChatGPT, Z.ai, Codex, personnalisé), fenêtres glissantes ou fixes.
- Jauge, restant, compte à rebours, `REINIT.` au format J3DS, statuts ACTIF / DISPONIBLE / HORS LIMITE / À VÉRIFIER.
- Alertes 50/75/90/100 % sans doublon, réarmées à la libération ; notification système, vibration, bannière.
- Rythme conseillé (unités/heure, intervalle, réserve de 10 %) et compte recommandé.
- Optimiseur de prompt : score, 6 critères, termes vagues, politesse superflue, questions à regrouper, tokens estimés, version restructurée, bouton « Compter l'envoi ».
- Conseils de fréquence adaptés au niveau de consommation.
- Export/import JSON (synchronisation PC ↔ mobile), purge automatique au-delà de 35 jours.
- PWA : manifest, service worker hors ligne, build en fichier unique `dist/index.html`.

## Tests exécutés
- `npm test` : **19/19 réussis** (Node v22.23.5, local).
- `npm run build` : OK (39,7 Ko).
- Contrôle visuel Playwright/Chromium, viewport mobile 390×844 et PC 1280×800 : aucune erreur console.

## Résultats CI
- Run 47057756323 sur `569c634` : **succès** — Node 18, 20 et 22 : 19/19 tests, build OK, `node --check` OK, scan de secrets OK.
- Avertissement non bloquant : `actions/checkout@v4` et `actions/setup-node@v4` ciblent Node 20 (déprécié sur les runners) ; Node 18 est en fin de vie.

## Travaux restants
1. Moderniser la CI : versions récentes des actions, matrice Node 20/22/24.
2. Renseigner les plafonds réels de chaque compte (lus sur chaque plateforme).
3. v0.2 : import automatique pour les API facturées à l'usage (OpenAI Usage API, Anthropic Admin API) — clé côté utilisateur, jamais dans le dépôt.
4. v0.2 : bibliothèque de prompts modèles par type de tâche ; historique des scores.
5. v0.3 : alertes en arrière-plan (Periodic Background Sync ou petit serveur push), extension navigateur qui compte les envois automatiquement.

## Blocages
- Aucune API publique de quota pour les abonnements grand public : saisie manuelle en v0.1.

## Décisions attendues
- Hébergement statique pour l'accès mobile (GitHub Pages, Netlify…) — déploiement uniquement sur accord.

## Prochaine action concrète
Renseigner les plafonds réels dans l'onglet Comptes, puis démarrer la v0.2 (bibliothèque de prompts modèles).

## Jauges
- **JP** (v0.1 MVP) : 95 % — implémenté, testé, synchronisé, CI verte ; non déployé (hébergement à décider).
- **JPGLOB** (v0.1 → v0.3) : 38 %.
