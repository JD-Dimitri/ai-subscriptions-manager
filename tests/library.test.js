'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../src/core.js');

test('fichier vide ou blanc => aucun prompt', () => {
  assert.deepEqual(A.parsePromptFile('').prompts, []);
  assert.deepEqual(A.parsePromptFile('  \n\n ').prompts, []);
});

test('un seul prompt => méthode unique, texte intact', () => {
  const r = A.parsePromptFile('Rédige un mail de relance.\nTon cordial, 120 mots max.\n');
  assert.equal(r.method, 'unique');
  assert.equal(r.prompts.length, 1);
  assert.equal(r.prompts[0].text, 'Rédige un mail de relance.\nTon cordial, 120 mots max.');
});

test('séparateurs --- avec titres facultatifs', () => {
  const r = A.parsePromptFile('# Relance\nRédige une relance.\n---\nCorrige ce texte.\n\n***\n# SEO\nListe 5 titres.');
  assert.equal(r.method, 'séparateurs');
  assert.equal(r.prompts.length, 3);
  assert.equal(r.prompts[0].title, 'Relance');
  assert.equal(r.prompts[0].text, 'Rédige une relance.');
  assert.equal(r.prompts[1].title, 'Corrige ce texte.');
  assert.equal(r.prompts[2].title, 'SEO');
});

test('titres Markdown', () => {
  const r = A.parsePromptFile('Intro ignorée\n## Code review\nAnalyse ce code.\nFormat liste.\n## Traduction\nTraduis en anglais.');
  assert.equal(r.method, 'titres');
  assert.deepEqual(r.prompts.map(p => p.title), ['Code review', 'Traduction']);
  assert.equal(r.prompts[0].text, 'Analyse ce code.\nFormat liste.');
});

test('libellés Prompt N / Invite N', () => {
  const r = A.parsePromptFile('Prompt 1 : Résume ce PDF.\nEn 5 points.\nPrompt 2 - Compare A et B.\n**Invite 3**: Liste les risques.');
  assert.equal(r.method, 'libellés');
  assert.equal(r.prompts.length, 3);
  assert.equal(r.prompts[0].text, 'Résume ce PDF.\nEn 5 points.');
  assert.equal(r.prompts[2].text, 'Liste les risques.');
});

test('blocs séparés par deux lignes vides, une seule ligne vide conservée', () => {
  const r = A.parsePromptFile('Rédige un post.\n\nTon pro.\n\n\nCorrige ce mail.\r\n\r\n\r\nTraduis ce texte.');
  assert.equal(r.method, 'lignes vides');
  assert.equal(r.prompts.length, 3);
  assert.equal(r.prompts[0].text, 'Rédige un post.\n\nTon pro.');
});

test('un seul titre Markdown ne découpe pas', () => {
  const r = A.parsePromptFile('# Mon prompt\nRédige un plan.\nFormat liste.');
  assert.equal(r.method, 'unique');
});

test('BOM et titres longs tronqués', () => {
  const long = 'A'.repeat(100);
  const r = A.parsePromptFile('﻿' + long + '\n---\nB');
  assert.ok(!r.prompts[0].text.startsWith('﻿'));
  assert.ok(r.prompts[0].title.length <= 58);
  assert.ok(r.prompts[0].title.endsWith('…'));
});

test('fichier trop volumineux refusé', () => {
  assert.throws(() => A.parsePromptFile('x'.repeat(1000001)), /trop volumineux/);
});

test('document de bibliothèque et validation d\'état', () => {
  const d = A.makeLibraryDoc('mes-prompts.txt', [{ title: 't', text: 'x' }], 1);
  assert.equal(d.name, 'mes-prompts');
  assert.match(d.id, /^doc-/);
  const acc = { id: 'a', windowHours: 5 };
  assert.ok(A.validateState({ accounts: [acc], events: [], library: [d] }));
  assert.ok(A.validateState({ accounts: [acc], events: [] }), 'ancien format accepté');
  assert.ok(!A.validateState({ accounts: [acc], events: [], library: [{ id: 1 }] }));
});
