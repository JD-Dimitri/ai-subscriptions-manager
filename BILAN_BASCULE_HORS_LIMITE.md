# BILAN_BASCULE_HORS_LIMITE — AI Subscriptions Manager

_Mis à jour le 03/12/2026 à 07:55 (Europe/Paris)_

| Élément | État |
|---|---|
| Projet | AI Subscriptions Manager (PWA PC/mobile : quotas IA + optimiseur de prompts) |
| Dépôt | **Aucun dépôt distant** : à créer (proposé : `JD-Dimitri/ai-subscriptions-manager`, privé) |
| Branche | `main` locale (git initialisé, rien de commité) |
| Dernier commit | Aucun (autorisation de commit/push non encore donnée) |
| État Git | Tous les fichiers sont non suivis |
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
- Workflow `.github/workflows/ci.yml` écrit (Node 18/20/22, tests, build, `node --check`, scan de secrets).
- **Jamais exécuté** : pas encore de dépôt distant.

## Travaux restants
1. Créer le dépôt GitHub, premier commit, push, vérifier la CI.
2. Renseigner les plafonds réels de chaque compte (lus sur chaque plateforme).
3. v0.2 : import automatique pour les API facturées à l'usage (OpenAI Usage API, Anthropic Admin API) — clé côté utilisateur, jamais dans le dépôt.
4. v0.2 : bibliothèque de prompts modèles par type de tâche ; historique des scores.
5. v0.3 : alertes en arrière-plan (Periodic Background Sync ou petit serveur push), extension navigateur qui compte les envois automatiquement.

## Blocages
- Aucune API publique de quota pour les abonnements grand public : saisie manuelle en v0.1.

## Décisions attendues
- Autoriser la création du dépôt + commit/push ?
- Visibilité du dépôt (privé recommandé).
- Hébergement statique pour l'accès mobile (GitHub Pages, Netlify…) — déploiement uniquement sur accord.

## Prochaine action concrète
Créer le dépôt `ai-subscriptions-manager`, pousser `main`, vérifier que la CI est verte.

## Jauges
- **JP** (v0.1 MVP) : 85 % — implémenté et testé localement ; non synchronisé, non déployé.
- **JPGLOB** (v0.1 → v0.3) : 35 %.
