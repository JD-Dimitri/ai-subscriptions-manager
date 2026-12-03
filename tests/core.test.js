'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../src/core.js');

const H = A.HOUR;
const NOW = Date.UTC(2026, 11, 3, 7, 0, 0);
const acc = (o) => Object.assign({ id: 'c', provider: 'Claude', plan: 'Pro', unit: 'messages', windowType: 'rolling', windowHours: 5, limit: 40 }, o);
const ev = (minAgo, extra) => Object.assign({ accountId: 'c', ts: NOW - minAgo * 60000, amount: 1 }, extra);

test('fenêtre glissante : ignore les événements hors fenêtre', () => {
  const events = [ev(10), ev(60), ev(299), ev(301), ev(600)];
  const u = A.computeUsage(acc(), events, NOW);
  assert.equal(u.used, 3);
  assert.equal(u.remaining, 37);
  assert.equal(u.status, 'ACTIF');
});

test('fenêtre glissante : prochaine libération = plus ancien + durée', () => {
  const u = A.computeUsage(acc(), [ev(240), ev(10)], NOW);
  assert.equal(u.nextReset, NOW - 240 * 60000 + 5 * H);
});

test('fenêtre fixe : ancrage hebdomadaire', () => {
  const anchor = NOW - 30 * H; // ouverte il y a 30 h
  const a = acc({ windowType: 'fixed', windowHours: 168, resetAnchor: anchor });
  const events = [ev(60), ev(31 * 60)]; // le second est avant l'ancrage
  const u = A.computeUsage(a, events, NOW);
  assert.equal(u.used, 1);
  assert.equal(u.nextReset, anchor + 168 * H);
});

test('fenêtre fixe : ancrage ancien => fenêtre courante recalculée', () => {
  const anchor = NOW - (168 * 3 + 2) * H;
  const a = acc({ windowType: 'fixed', windowHours: 168, resetAnchor: anchor });
  assert.equal(A.windowStart(a, NOW), NOW - 2 * H);
});

test('plafond non renseigné => À VÉRIFIER, pas de pourcentage inventé', () => {
  const u = A.computeUsage(acc({ limit: null }), [ev(5)], NOW);
  assert.equal(u.status, 'À VÉRIFIER');
  assert.equal(u.limit, null);
  assert.equal(u.level, 0);
});

test('statuts DISPONIBLE et HORS LIMITE', () => {
  assert.equal(A.computeUsage(acc(), [], NOW).status, 'DISPONIBLE');
  const many = Array.from({ length: 40 }, (_, i) => ev(i + 1));
  const u = A.computeUsage(acc(), many, NOW);
  assert.equal(u.status, 'HORS LIMITE');
  assert.equal(u.pacing.perHour, 0);
});

test('montant et tokens agrégés', () => {
  const u = A.computeUsage(acc(), [ev(5, { amount: 3, tokens: 1200 }), ev(6, { tokens: 300 })], NOW);
  assert.equal(u.used, 4);
  assert.equal(u.tokens, 1500);
});

test('alertes : seuils franchis une seule fois, réarmées après reset', () => {
  const a = acc({ limit: 10 });
  const ev8 = Array.from({ length: 8 }, (_, i) => ev(i + 1));
  let r = A.checkAlerts([a], ev8, {}, NOW);
  assert.equal(r.alerts.length, 1);
  assert.equal(r.alerts[0].level, 75);
  r = A.checkAlerts([a], ev8, r.lastLevels, NOW);
  assert.equal(r.alerts.length, 0, 'pas de doublon');
  const ev9 = ev8.concat([ev(0.5)]);
  r = A.checkAlerts([a], ev9, r.lastLevels, NOW);
  assert.equal(r.alerts[0].level, 90);
  r = A.checkAlerts([a], [], r.lastLevels, NOW);
  assert.equal(r.lastLevels.c, 0, 'réarmement');
});

test('rythme conseillé : conserve 10 % de réserve', () => {
  const p = A.pacing(acc(), 0, 40, NOW + 4 * H, NOW);
  assert.equal(p.perHour, 9); // (40 - 4) / 4
  assert.equal(p.intervalMin, 7);
});

test('recommandation : compte le moins entamé', () => {
  const a1 = acc({ id: 'a', limit: 10 });
  const a2 = acc({ id: 'b', limit: 10 });
  const events = [ev(1, { accountId: 'a' }), ev(2, { accountId: 'a' }), ev(3, { accountId: 'b' })];
  assert.equal(A.recommendAccount([a1, a2], events, NOW), 'b');
  assert.equal(A.recommendAccount([acc({ limit: null })], [], NOW), null);
});

test('estimation de tokens', () => {
  assert.equal(A.estimateTokens(''), 0);
  assert.ok(A.estimateTokens('a'.repeat(400)) === 100);
  assert.ok(A.estimateTokens('un deux trois quatre') >= 5);
});

test('analyse : prompt vague et poli => score bas + conseils', () => {
  const r = A.analyzePrompt('Bonjour, peux-tu améliorer un peu mon texte stp merci');
  assert.ok(r.score < 50, 'score ' + r.score);
  assert.ok(r.vague.length >= 1);
  assert.ok(r.fillers.length >= 1);
  assert.ok(r.tips.some(t => /format/i.test(t.text)));
});

test('analyse : prompt structuré => score élevé', () => {
  const p = 'Tu es expert SEO. Contexte : mon projet est un site de plombier à Lyon, public particuliers. ' +
    'Rédige 5 titres de page uniquement en français, sans emoji. Format : liste à puces, 60 caractères max chacun. ' +
    'Exemple : "Plombier Lyon 3 – dépannage 7j/7".';
  const r = A.analyzePrompt(p);
  assert.ok(r.score >= 85, 'score ' + r.score);
  assert.ok(r.checks.action && r.checks.context && r.checks.format && r.checks.constraints);
});

test('analyse : questions multiples => conseil de regroupement', () => {
  const r = A.analyzePrompt('Explique X ? Et Y ? Et Z ? Pour mon projet, format liste.');
  assert.ok(r.tips.some(t => /UN seul message/.test(t.text)));
});

test('optimisation : retire la politesse et ajoute le gabarit', () => {
  const o = A.optimizePrompt('Bonjour, peux-tu rédige un mail de relance merci');
  assert.ok(!/bonjour|merci|peux-tu/i.test(o));
  assert.match(o, /FORMAT :/);
  assert.match(o, /CONTEXTE :/);
});

test('format REINIT. Europe/Paris', () => {
  // 3 déc. 2026 07:00 UTC = 08:00 à Paris (hiver)
  assert.equal(A.formatReinit(NOW), 'REINIT. = 03/12/2026 à 08:00');
  assert.equal(A.formatReinit(null), 'REINIT. = inconnue');
});

test('durées lisibles', () => {
  assert.equal(A.formatDuration(30 * 60000), '30 min');
  assert.equal(A.formatDuration(125 * 60000), '2 h 05');
  assert.equal(A.formatDuration(0), 'maintenant');
});

test('validation d\'import et purge', () => {
  assert.ok(A.validateState({ accounts: [acc()], events: [] }));
  assert.ok(!A.validateState({ accounts: [{ id: 1 }], events: [] }));
  assert.ok(!A.validateState(null));
  const kept = A.pruneEvents([ev(10), { accountId: 'c', ts: NOW - 40 * A.DAY }], NOW, 35);
  assert.equal(kept.length, 1);
});

test('presets : aucun plafond pré-rempli', () => {
  assert.ok(A.PRESETS.every(p => p.limit === null));
});
