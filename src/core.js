/*
 * AI Subscriptions Manager — moteur métier (sans dépendance, navigateur + Node).
 * Suivi des quotas IA, alertes, rythme conseillé et optimisation de prompts.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AQM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HOUR = 3600 * 1000;
  const DAY = 24 * HOUR;

  /*
   * Modèles de comptes. Les plafonds réels changent souvent et dépendent de
   * l'offre : ils ne sont JAMAIS pré-remplis. limit = null => statut À VÉRIFIER
   * tant que l'utilisateur n'a pas saisi la valeur lue sur sa plateforme.
   */
  const PRESETS = [
    { id: 'claude', provider: 'Claude', plan: 'Pro / Max', unit: 'messages', windowType: 'rolling', windowHours: 5, limit: null,
      note: 'Fenêtre de session glissante + plafond hebdomadaire possible : créer un 2e compte "Claude hebdo" (fixe, 168 h) si besoin.' },
    { id: 'chatgpt', provider: 'ChatGPT', plan: 'Plus / Pro', unit: 'messages', windowType: 'rolling', windowHours: 3, limit: null,
      note: 'Plafonds variables selon le modèle choisi : un compte par modèle si nécessaire.' },
    { id: 'zai', provider: 'Z.ai', plan: 'GLM Coding Plan', unit: 'prompts', windowType: 'rolling', windowHours: 5, limit: null,
      note: 'Vérifier le plafond par fenêtre dans la console Z.ai.' },
    { id: 'codex', provider: 'Codex', plan: 'ChatGPT', unit: 'tâches', windowType: 'rolling', windowHours: 5, limit: null,
      note: 'Partage parfois le quota ChatGPT : à vérifier.' }
  ];

  const THRESHOLDS = [50, 75, 90, 100];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------------- Fenêtres de quota ---------------- */

  /** Début de la fenêtre courante. rolling : now - durée ; fixed : dernier ancrage. */
  function windowStart(account, now) {
    const len = account.windowHours * HOUR;
    if (account.windowType === 'fixed') {
      const anchor = Number(account.resetAnchor) || 0;
      if (now < anchor) return anchor - len * Math.ceil((anchor - now) / len);
      return anchor + Math.floor((now - anchor) / len) * len;
    }
    return now - len;
  }

  function eventsInWindow(account, events, now) {
    const start = windowStart(account, now);
    return events.filter(e => e.accountId === account.id && e.ts > start && e.ts <= now);
  }

  /** Prochaine libération de capacité (null si inconnue). */
  function nextReset(account, events, now) {
    const len = account.windowHours * HOUR;
    if (account.windowType === 'fixed') {
      if (!account.resetAnchor) return null;
      return windowStart(account, now) + len;
    }
    const inWin = eventsInWindow(account, events, now);
    if (!inWin.length) return null;
    const oldest = Math.min.apply(null, inWin.map(e => e.ts));
    return oldest + len;
  }

  function statusFor(pct, limit) {
    if (limit == null || !(limit > 0)) return 'À VÉRIFIER';
    if (pct >= 100) return 'HORS LIMITE';
    if (pct > 0) return 'ACTIF';
    return 'DISPONIBLE';
  }

  function alertLevel(pct) {
    let lvl = 0;
    for (const t of THRESHOLDS) if (pct >= t) lvl = t;
    return lvl;
  }

  /** Synthèse complète d'un compte à l'instant now. */
  function computeUsage(account, events, now) {
    const inWin = eventsInWindow(account, events, now);
    const used = inWin.reduce((s, e) => s + (Number(e.amount) || 1), 0);
    const tokens = inWin.reduce((s, e) => s + (Number(e.tokens) || 0), 0);
    const limit = account.limit > 0 ? Number(account.limit) : null;
    const pct = limit ? (used / limit) * 100 : 0;
    const remaining = limit ? Math.max(0, limit - used) : null;
    const reset = nextReset(account, events, now);
    return {
      accountId: account.id, used, tokens, limit, remaining,
      pct: Math.round(pct * 10) / 10,
      status: statusFor(pct, limit),
      level: limit ? alertLevel(pct) : 0,
      nextReset: reset,
      pacing: pacing(account, used, limit, reset, now)
    };
  }

  /**
   * Rythme conseillé : répartir la capacité restante jusqu'à la libération
   * en gardant 10 % de réserve pour les imprévus.
   */
  function pacing(account, used, limit, reset, now) {
    if (!limit) return { advice: 'Renseigner le plafond pour obtenir un rythme conseillé.', perHour: null, intervalMin: null };
    const remaining = Math.max(0, limit - used);
    const reserve = Math.ceil(limit * 0.1);
    const usable = Math.max(0, remaining - reserve);
    const hoursLeft = reset ? Math.max((reset - now) / HOUR, 1 / 60) : account.windowHours;
    if (remaining === 0) {
      return { advice: 'Quota épuisé : basculer sur un autre compte ou attendre la libération.', perHour: 0, intervalMin: null };
    }
    if (usable === 0) {
      return { advice: 'Réserve atteinte : garder les ' + remaining + ' ' + account.unit + ' restants pour l\'essentiel.', perHour: 0, intervalMin: null };
    }
    const perHour = Math.round((usable / hoursLeft) * 10) / 10;
    const intervalMin = Math.max(1, Math.round(60 / Math.max(perHour, 0.01)));
    return {
      advice: 'Max ≈ ' + perHour + ' ' + account.unit + '/h, soit 1 toutes les ' + intervalMin + ' min (réserve de ' + reserve + ' conservée).',
      perHour, intervalMin
    };
  }

  /**
   * Détermine les nouvelles alertes à émettre. `lastLevels` mémorise le dernier
   * seuil notifié par compte pour éviter les doublons ; il est remis à zéro
   * quand la consommation redescend (nouvelle fenêtre).
   */
  function checkAlerts(accounts, events, lastLevels, now) {
    const next = Object.assign({}, lastLevels);
    const alerts = [];
    for (const acc of accounts) {
      const u = computeUsage(acc, events, now);
      const prev = next[acc.id] || 0;
      if (u.level > prev) {
        alerts.push({ accountId: acc.id, level: u.level, title: titleFor(acc, u), body: u.pacing.advice });
      }
      next[acc.id] = u.level;
    }
    return { alerts, lastLevels: next };
  }

  function titleFor(acc, u) {
    const name = acc.provider + (acc.plan ? ' (' + acc.plan + ')' : '');
    if (u.level >= 100) return '⛔ ' + name + ' : quota atteint';
    if (u.level >= 90) return '🔴 ' + name + ' : ' + u.pct + ' % consommé';
    if (u.level >= 75) return '🟠 ' + name + ' : ' + u.pct + ' % consommé';
    return '🟡 ' + name + ' : ' + u.pct + ' % consommé';
  }

  /** Compte à privilégier maintenant : plus forte capacité restante relative. */
  function recommendAccount(accounts, events, now) {
    const scored = accounts
      .map(a => ({ a, u: computeUsage(a, events, now) }))
      .filter(x => x.u.limit && x.u.remaining > 0)
      .sort((x, y) => (y.u.remaining / y.u.limit) - (x.u.remaining / x.u.limit));
    return scored.length ? scored[0].a.id : null;
  }

  /* ---------------- Optimiseur de prompt ---------------- */

  /** Estimation de tokens (heuristique ±20 % : ~4 caractères/token, plancher mots×1,3). */
  function estimateTokens(text) {
    if (!text) return 0;
    const chars = text.length;
    const words = (text.trim().match(/\S+/g) || []).length;
    return Math.ceil(Math.max(chars / 4, words * 1.3));
  }

  const FILLERS = [
    /\bs'il (te|vous) pla[iî]t\b/gi, /\bmerci( beaucoup| d'avance)?\b/gi, /\bbonjour\b/gi, /\bsalut\b/gi,
    /\best-ce que tu (pourrais|peux)\b/gi, /\b(pourrais|peux)-tu\b/gi, /\bj'aimerais (bien |que tu )?/gi,
    /\bplease\b/gi, /\bcould you\b/gi, /\bthanks?( you)?\b/gi
  ];
  const VAGUE = [
    /\bquelque chose\b/gi, /\bun peu\b/gi, /\betc\.?/gi, /\bdes trucs?\b/gi, /\bmieux\b/gi,
    /\bam[ée]liore[rz]?\b/gi, /\bbien fait\b/gi, /\bsympa\b/gi, /\bstuff\b/gi, /\bbetter\b/gi
  ];
  const ACTION_VERBS = /\b(r[ée]dige|[ée]cris|cr[ée]e|g[ée]n[èe]re|analyse|compare|r[ée]sume|corrige|traduis|liste|explique|code|impl[ée]mente|refactorise|calcule|classe|extrais|v[ée]rifie|propose|conçois|write|create|generate|analy[sz]e|compare|summari[sz]e|fix|translate|list|explain|implement)\b/i;
  const FORMAT = /\b(format|tableau|liste|json|markdown|csv|puces|[ée]tapes|bullet|table|sections?|plan|code|fichier|max(imum)?\s*\d+|\d+\s*(mots|lignes|caract[èe]res|words|lines|points))\b/i;
  const CONTEXT = /\b(contexte|je suis|nous sommes|mon projet|pour (un|une|des|mon|ma)|public|cible|audience|objectif|but|context|i am|we are|goal)\b/i;
  const CONSTRAINTS = /\b(sans|ne pas|n'utilise pas|uniquement|seulement|obligatoire|doit|contrainte|limite|[ée]vite|must|only|never|avoid|without)\b/i;
  const EXAMPLE = /\b(exemple|par ex|ex\s*:|comme ceci|e\.g\.|example|such as)\b|```/i;
  const ROLE = /\b(tu es|agis comme|en tant que|r[ôo]le|you are|act as)\b/i;

  function countMatches(text, regs) {
    let n = 0; const found = [];
    for (const r of regs) { const m = text.match(r); if (m) { n += m.length; found.push.apply(found, m.map(s => s.trim())); } }
    return { n, found: Array.from(new Set(found.map(s => s.toLowerCase()))) };
  }

  /**
   * Analyse un prompt et renvoie score, constats et recommandations concrètes
   * pour obtenir une réponse exploitable du premier coup (= moins d'allers-retours,
   * donc moins de quota consommé).
   */
  function analyzePrompt(text, opts) {
    opts = opts || {};
    const t = String(text || '');
    const tokens = estimateTokens(t);
    const words = (t.trim().match(/\S+/g) || []).length;
    const questions = (t.match(/\?/g) || []).length;
    const fillers = countMatches(t, FILLERS);
    const vague = countMatches(t, VAGUE);
    const checks = {
      role: ROLE.test(t), context: CONTEXT.test(t), action: ACTION_VERBS.test(t),
      format: FORMAT.test(t), constraints: CONSTRAINTS.test(t), example: EXAMPLE.test(t)
    };
    const tips = [];
    let score = 100;

    if (!t.trim()) return { score: 0, tokens: 0, words: 0, checks, tips: [{ level: 'info', text: 'Saisir un prompt à analyser.' }], fillers: [], vague: [] };

    if (!checks.action) { score -= 20; tips.push({ level: 'high', text: 'Commencer par un verbe d\'action précis (rédige, compare, corrige, liste…) : la tâche doit être explicite.' }); }
    if (!checks.context) { score -= 15; tips.push({ level: 'high', text: 'Ajouter 1–2 phrases de contexte (projet, public cible, objectif) : évite une réponse générique suivie d\'une relance.' }); }
    if (!checks.format) { score -= 15; tips.push({ level: 'high', text: 'Imposer le format de sortie (tableau, liste, JSON, nb de mots/lignes) : réduit la longueur de réponse et les reformulations.' }); }
    if (!checks.constraints) { score -= 8; tips.push({ level: 'mid', text: 'Préciser les contraintes (à faire / à éviter, langue, technologie, ton).' }); }
    if (!checks.role && words > 25) { score -= 4; tips.push({ level: 'low', text: 'Optionnel : fixer un rôle ("Tu es développeur senior Symfony") pour cadrer le niveau d\'expertise.' }); }
    if (!checks.example && words > 40) { score -= 4; tips.push({ level: 'low', text: 'Un court exemple du résultat attendu vaut souvent un paragraphe d\'explication.' }); }
    if (vague.n) { score -= Math.min(15, vague.n * 5); tips.push({ level: 'mid', text: 'Remplacer les termes vagues (' + vague.found.join(', ') + ') par des critères mesurables.' }); }
    if (fillers.n) { score -= Math.min(6, fillers.n * 2); tips.push({ level: 'low', text: 'Formules de politesse superflues (' + fillers.found.join(', ') + ') : supprimables sans perte.' }); }
    if (questions >= 3) { score -= 5; tips.push({ level: 'mid', text: questions + ' questions détectées : les numéroter dans UN seul message plutôt que d\'envoyer plusieurs messages (1 message = 1 unité de quota).' }); }
    if (words < 8) { score -= 10; tips.push({ level: 'high', text: 'Prompt trop court : forte probabilité de devoir relancer. Viser 30–150 mots pour une tâche standard.' }); }
    if (tokens > 1500) { score -= 8; tips.push({ level: 'mid', text: 'Prompt long (~' + tokens + ' tokens) : déposer les documents de référence une seule fois (projet / fichier joint) puis y faire référence.' }); }

    score = clamp(Math.round(score), 0, 100);
    if (!tips.length) tips.push({ level: 'ok', text: 'Prompt bien structuré : envoyer tel quel.' });
    return { score, tokens, words, questions, checks, tips, fillers: fillers.found, vague: vague.found };
  }

  /** Version épurée + gabarit structuré à compléter. */
  function optimizePrompt(text) {
    let t = String(text || '');
    for (const r of FILLERS) t = t.replace(r, '');
    t = t.replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s,.;:!]+/, '').replace(/[ \t]{2,}/g, ' ').trim();
    if (t) t = t.charAt(0).toUpperCase() + t.slice(1);
    const a = analyzePrompt(t);
    const parts = [];
    if (!a.checks.role) parts.push('RÔLE : [ex. Tu es expert …]');
    if (!a.checks.context) parts.push('CONTEXTE : [projet, public, objectif en 1–2 phrases]');
    parts.push('TÂCHE : ' + (t || '[verbe d\'action + objet précis]'));
    if (!a.checks.constraints) parts.push('CONTRAINTES : [à faire / à éviter, langue, techno]');
    if (!a.checks.format) parts.push('FORMAT : [ex. tableau 3 colonnes, 150 mots max]');
    parts.push('Si une information manque, pose UNE question groupée avant de répondre.');
    return parts.join('\n');
  }

  /* ---------------- Conseils de fréquence et d'usage ---------------- */

  function usageAdvice(account, usage) {
    const tips = [
      'Grouper les demandes liées dans un seul message structuré (numéroter les points).',
      'Ouvrir une nouvelle conversation quand le fil devient long : l\'historique est relu à chaque message et alourdit la consommation.',
      'Réserver le modèle le plus puissant aux tâches complexes ; un modèle plus léger suffit pour reformuler, traduire, résumer.',
      'Demander une réponse concise et un format imposé plutôt que de relancer pour raccourcir.'
    ];
    if (usage.level >= 75) tips.unshift('Au-delà de 75 % : ne plus envoyer que des prompts relus (score ≥ 80 dans l\'optimiseur).');
    if (usage.level >= 90) tips.unshift('Au-delà de 90 % : basculer les tâches simples vers un autre compte disponible.');
    return tips;
  }

  /* ---------------- Utilitaires ---------------- */

  function formatDuration(ms) {
    if (ms == null) return '—';
    if (ms <= 0) return 'maintenant';
    const m = Math.round(ms / 60000);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    if (h < 24) return h + ' h ' + String(r).padStart(2, '0');
    return Math.floor(h / 24) + ' j ' + (h % 24) + ' h';
  }

  /** Format imposé J3DS : REINIT. = JJ/MM/AAAA à HH:mm (Europe/Paris). */
  function formatReinit(ts) {
    if (!ts) return 'REINIT. = inconnue';
    const parts = new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date(ts));
    const g = k => (parts.find(p => p.type === k) || {}).value;
    return 'REINIT. = ' + g('day') + '/' + g('month') + '/' + g('year') + ' à ' + g('hour') + ':' + g('minute');
  }

  function pruneEvents(events, now, keepDays) {
    const min = now - (keepDays || 35) * DAY;
    return events.filter(e => e.ts >= min);
  }


  /* ---------------- Import de fichiers de prompts ---------------- */

  const MAX_FILE_CHARS = 1000000;
  const MAX_PROMPTS = 500;

  function titleOf(text) {
    const first = (text.split('\n').find(l => l.trim()) || '').replace(/^[#>*\-\d.)\s]+/, '').trim();
    return first.length > 60 ? first.slice(0, 57).trimEnd() + '…' : (first || 'Sans titre');
  }

  /**
   * Découpe un fichier texte en prompts. Méthodes, dans l'ordre :
   * 1. séparateurs ---, ***, ===, ___ sur une ligne seule ;
   * 2. titres Markdown (# …) ;
   * 3. libellés « Prompt 1 : », « Invite 2 - » … en début de ligne ;
   * 4. blocs séparés par au moins deux lignes vides ;
   * sinon le fichier entier est un seul prompt.
   */
  function parsePromptFile(raw) {
    let text = String(raw || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    if (text.length > MAX_FILE_CHARS) throw new Error('Fichier trop volumineux (1 000 000 caractères max).');
    if (!text.trim()) return { method: 'vide', prompts: [] };
    const lines = text.split('\n');
    const clean = arr => arr.map(p => ({ title: (p.title || titleOf(p.text)).trim(), text: p.text.trim() }))
      .filter(p => p.text).slice(0, MAX_PROMPTS);

    // 1. Séparateurs
    const SEP = /^\s*(-{3,}|\*{3,}|={3,}|_{3,})\s*$/;
    if (lines.some(l => SEP.test(l))) {
      const parts = []; let cur = [];
      for (const l of lines) { if (SEP.test(l)) { parts.push(cur.join('\n')); cur = []; } else cur.push(l); }
      parts.push(cur.join('\n'));
      const prompts = clean(parts.map(t => {
        const m = t.trim().match(/^#{1,6}\s+(.+)\n([\s\S]*)$/);
        return m && m[2].trim() ? { title: m[1], text: m[2] } : { text: t };
      }));
      if (prompts.length > 1) return { method: 'séparateurs', prompts };
    }

    // 2. Titres Markdown
    const H = /^#{1,6}\s+(.+)$/;
    if (lines.filter(l => H.test(l)).length >= 2) {
      const parts = []; let cur = null;
      for (const l of lines) {
        const m = l.match(H);
        if (m) { if (cur) parts.push(cur); cur = { title: m[1], body: [] }; }
        else if (cur) cur.body.push(l);
      }
      if (cur) parts.push(cur);
      const prompts = clean(parts.map(p => ({ title: p.title, text: p.body.join('\n') })));
      if (prompts.length > 1) return { method: 'titres', prompts };
    }

    // 3. Libellés « Prompt N »
    const L = /^\s*(?:\*\*)?(?:prompt|invite)\s*(?:n[°o]\s*)?\d+(?:\*\*)?\s*[:.)\-–—]\s*(.*)$/i;
    if (lines.filter(l => L.test(l)).length >= 2) {
      const parts = []; let cur = null;
      for (const l of lines) {
        const m = l.match(L);
        if (m) { if (cur) parts.push(cur); cur = [m[1]]; }
        else if (cur) cur.push(l);
      }
      if (cur) parts.push(cur);
      const prompts = clean(parts.map(p => ({ text: p.join('\n') })));
      if (prompts.length > 1) return { method: 'libellés', prompts };
    }

    // 4. Doubles lignes vides
    const blocks = text.split(/\n[ \t]*\n[ \t]*\n+/);
    if (blocks.filter(b => b.trim()).length > 1) {
      const prompts = clean(blocks.map(t => ({ text: t })));
      if (prompts.length > 1) return { method: 'lignes vides', prompts };
    }

    return { method: 'unique', prompts: clean([{ text }]) };
  }

  /** Document de bibliothèque prêt à sauvegarder. */
  function makeLibraryDoc(name, prompts, now) {
    return {
      id: 'doc-' + (now || Date.now()).toString(36) + Math.random().toString(36).slice(2, 6),
      name: String(name || 'Prompts').replace(/\.(txt|md|markdown|text)$/i, '').slice(0, 80) || 'Prompts',
      importedAt: now || Date.now(),
      prompts: prompts.map(p => ({ title: p.title, text: p.text }))
    };
  }

  function validateState(s) {
    return !!(s && Array.isArray(s.accounts) && Array.isArray(s.events) &&
      s.accounts.every(a => a && typeof a.id === 'string' && a.windowHours > 0) &&
      (s.library === undefined || (Array.isArray(s.library) && s.library.every(d => d && typeof d.id === 'string' && Array.isArray(d.prompts)))));
  }

  return {
    HOUR, DAY, PRESETS, THRESHOLDS,
    windowStart, eventsInWindow, nextReset, computeUsage, pacing, alertLevel, statusFor,
    checkAlerts, recommendAccount, estimateTokens, analyzePrompt, optimizePrompt, usageAdvice,
    formatDuration, formatReinit, pruneEvents, validateState, parsePromptFile, makeLibraryDoc
  };
});
