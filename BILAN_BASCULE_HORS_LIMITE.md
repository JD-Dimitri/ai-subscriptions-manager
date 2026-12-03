# BILAN_BASCULE_HORS_LIMITE — AI Subscriptions Manager

_Mis à jour le 03/12/2026 à 10:25 (Europe/Paris)_

| Élément | État |
|---|---|
| Projet | AI Subscriptions Manager (PWA PC/mobile : quotas IA + optimiseur de prompts) |
| Dépôt | https://github.com/JD-Dimitri/ai-subscriptions-manager |
| Branche | `feat/admin-auth` (pull request vers `main`, fusion à décider par le propriétaire) ; `main` = `aebb898` |
| Dernier commit fonctionnel | `569c634` feat: AI Subscriptions Manager v0.1.0 (posé sur `0fe0829` Initial commit GitHub) |
| État Git | Propre, synchronisé avec `origin/main` |
| Environnement | Claude (session cloud) — ACTIF |

## Fonctionnalités réalisées

### v0.2.0 — Espace Admin (branche `feat/admin-auth`)
- Comptes et Données déplacés dans **Admin** (sous-onglets Comptes / Données / Sécurité) ; barre principale : Quotas, Prompt, Admin.
- Création de l'accès au premier lancement : identifiant + mot de passe (règles affichées en direct, jauge de force, confirmation).
- Connexion avec **bouton œil** afficher/masquer (accessible : `aria-pressed`, libellé dynamique) sur tous les champs mot de passe.
- Lien **« Mot de passe oublié ? »** (`#admin-reset`) : réinitialisation par code de récupération affiché une seule fois ; nouveau code émis après chaque réinitialisation.
- Code perdu : remise à zéro complète (saisie EFFACER + double confirmation).
- Empreinte PBKDF2-SHA256 310 000 itérations, sel aléatoire, comparaison à temps constant ; aucun secret en clair.
- Blocage progressif après 5 échecs (30 s, doublé à chaque échec, plafond 15 min) ; message d'erreur générique.
- Session 30 min d'inactivité, prolongée à chaque action ; déconnexion manuelle.
- Sécurité : changement de mot de passe, régénération du code.
- Correctif : le rafraîchissement périodique ne vole plus le focus pendant la saisie.

### v0.1.0
- Comptes multi-fournisseurs (modèles Claude, ChatGPT, Z.ai, Codex, personnalisé), fenêtres glissantes ou fixes.
- Jauge, restant, compte à rebours, `REINIT.` au format J3DS, statuts ACTIF / DISPONIBLE / HORS LIMITE / À VÉRIFIER.
- Alertes 50/75/90/100 % sans doublon, réarmées à la libération ; notification système, vibration, bannière.
- Rythme conseillé (unités/heure, intervalle, réserve de 10 %) et compte recommandé.
- Optimiseur de prompt : score, 6 critères, termes vagues, politesse superflue, questions à regrouper, tokens estimés, version restructurée, bouton « Compter l'envoi ».
- Conseils de fréquence adaptés au niveau de consommation.
- Export/import JSON (synchronisation PC ↔ mobile), purge automatique au-delà de 35 jours.
- PWA : manifest, service worker hors ligne, build en fichier unique `dist/index.html`.

## Tests exécutés
- `npm test` : **31/31 réussis** (19 moteur + 12 authentification, Node v22.23.5, local).
- `npm run test:e2e` : **16 étapes réussies**, 0 erreur console, stable sur 4 passages consécutifs (Playwright/Chromium, 390×844).
- `npm run build` : OK (70 Ko).
- Contrôle visuel Playwright/Chromium, viewport mobile 390×844 et PC 1280×800 : aucune erreur console.

## Résultats CI
- Run 47057756323 sur `569c634` : **succès** — Node 18, 20 et 22 : 19/19 tests, build OK, `node --check` OK, scan de secrets OK.
- Avertissement non bloquant : `actions/checkout@v4` et `actions/setup-node@v4` ciblent Node 20 (déprécié sur les runners) ; Node 18 est en fin de vie.

## Travaux restants
1. Relire et fusionner la pull request `feat/admin-auth` (décision propriétaire).
2. Importer le dossier de prompts du téléphone comme bibliothèque de modèles (zip à joindre).
3. Moderniser la CI : versions récentes des actions, matrice Node 20/22/24.
4. Renseigner les plafonds réels de chaque compte (lus sur chaque plateforme).
5. v0.3 : import automatique pour les API facturées à l'usage (OpenAI Usage API, Anthropic Admin API) — clé côté utilisateur, jamais dans le dépôt.
6. Historique des scores de prompts.
7. v0.3 : alertes en arrière-plan (Periodic Background Sync ou petit serveur push), extension navigateur qui compte les envois automatiquement.

## Blocages
- Réinitialisation par e-mail impossible sans serveur (connexion externe à autoriser) : code de récupération en remplacement.
- Tests E2E non intégrés à la CI (Python + Playwright) : exécutés en local.
- Aucune API publique de quota pour les abonnements grand public : saisie manuelle en v0.1.

## Décisions attendues
- Hébergement statique pour l'accès mobile (GitHub Pages, Netlify…) — déploiement uniquement sur accord.

## Prochaine action concrète
Valider la pull request `feat/admin-auth`, puis joindre le zip du dossier de prompts.

## Jauges
- **JP** (v0.2 Espace Admin) : 90 % — implémenté, testé (unitaires + E2E) ; poussé sur branche, fusion non faite, non déployé.
- **JPGLOB** (v0.1 → v0.3) : 48 %.
