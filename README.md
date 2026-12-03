# AI Subscriptions Manager

> Application PC et mobile (PWA) qui suit la consommation des quotas IA (Claude, ChatGPT, Z.ai, Codex), envoie des alertes à 50/75/90/100 %, conseille un rythme d'utilisation et optimise les prompts pour économiser les quotas.

Fonctionnalités :

1. **Suit la consommation** des quotas IA par compte (Claude, ChatGPT, Z.ai, Codex, ou compte personnalisé).
2. **Lance des alertes** à 50 / 75 / 90 / 100 % du plafond (notification système + vibration + bannière).
3. **Indique le rythme** à tenir jusqu'à la libération du quota (messages/heure, intervalle conseillé, réserve de 10 %).
4. **Recommande le compte** à utiliser maintenant.
5. **Optimise les prompts** : score de précision, éléments manquants (verbe d'action, contexte, format, contraintes, rôle, exemple), termes vagues, formules superflues, questions à regrouper, estimation des tokens, et version restructurée prête à compléter.

## Démarrage

```bash
npm test          # 19 tests unitaires du moteur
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

## Limites connues (v0.1)

- La saisie de consommation est **manuelle** (+1 / +5 / annuler, ou « Compter l'envoi » depuis l'optimiseur). Les offres grand public (Claude Pro/Max, ChatGPT Plus, Z.ai Coding Plan) n'exposent pas d'API publique de quota.
- Les alertes se déclenchent quand l'application est ouverte ou revient au premier plan (pas de serveur push).
- L'estimation de tokens est heuristique (±20 %).

## Structure

```
index.html            Interface (onglets Quotas, Prompt, Comptes, Données)
src/core.js           Moteur métier pur (UMD : navigateur + Node)
sw.js                 Service worker (hors ligne, clic sur notification)
manifest.webmanifest  Installation PWA
scripts/build.js      Génère dist/index.html autonome
tests/core.test.js    Tests node:test
.github/workflows/    CI (Node 18/20/22, build, scan de secrets)
```
