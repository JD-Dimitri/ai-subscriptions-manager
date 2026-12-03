'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Auth = require('../src/auth.js');

const FAST = { iterations: 1000 }; // tests rapides ; la prod utilise Auth.ITERATIONS
const NOW = Date.UTC(2026, 11, 3, 9, 0, 0);
const PW = 'Quotas2026!ok';

async function admin() { return Auth.createAdmin('Dimitri', PW, Object.assign({ now: NOW }, FAST)); }

test('création : aucun mot de passe en clair, code au bon format', async () => {
  const { record, recoveryCode } = await admin();
  const json = JSON.stringify(record);
  assert.ok(!json.includes(PW));
  assert.ok(!json.includes(recoveryCode.replace(/-/g, '')));
  assert.match(recoveryCode, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  assert.equal(record.username, 'dimitri');
  assert.ok(Auth.validateRecord(record));
});

test('création : règles de mot de passe appliquées', async () => {
  await assert.rejects(Auth.createAdmin('dimitri', 'court1', FAST), /10 caractères/);
  await assert.rejects(Auth.createAdmin('dimitri', 'sanschiffreaucun', FAST), /chiffre/);
  await assert.rejects(Auth.createAdmin('dimitri', 'dimitri12345', FAST), /identifiant/);
  await assert.rejects(Auth.createAdmin('di', PW, FAST), /3 caractères/);
});

test('connexion : succès, identifiant insensible à la casse', async () => {
  const { record } = await admin();
  const r = await Auth.login(record, ' DIMITRI ', PW, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.record.failures, 0);
});

test('connexion : échec générique sans révéler le champ fautif', async () => {
  const { record } = await admin();
  const a = await Auth.login(record, 'dimitri', 'mauvais12345', NOW);
  const b = await Auth.login(record, 'autre', PW, NOW);
  assert.equal(a.ok, false);
  assert.equal(a.error, b.error);
  assert.equal(a.record.failures, 1);
});

test('verrouillage progressif après 5 échecs', async () => {
  let { record } = await admin();
  for (let i = 0; i < 5; i++) record = (await Auth.login(record, 'dimitri', 'x', NOW)).record;
  assert.equal(Auth.lockRemaining(record, NOW), 30000);
  const blocked = await Auth.login(record, 'dimitri', PW, NOW + 1000);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.lockMs > 0);
  const after = await Auth.login(record, 'dimitri', PW, NOW + 31000);
  assert.equal(after.ok, true, 'déblocage après le délai');
  record = (await Auth.login(record, 'dimitri', 'x', NOW + 31000)).record;
  assert.equal(Auth.lockRemaining(record, NOW + 31000), 60000, 'délai doublé');
});

test('réinitialisation : code valide => nouveau mot de passe et nouveau code', async () => {
  const { record, recoveryCode } = await admin();
  const r = await Auth.resetWithCode(record, 'dimitri', recoveryCode.toLowerCase(), 'Nouveau2026pass', NOW, FAST);
  assert.equal(r.ok, true);
  assert.notEqual(r.recoveryCode, recoveryCode);
  assert.equal((await Auth.login(r.record, 'dimitri', 'Nouveau2026pass', NOW)).ok, true);
  assert.equal((await Auth.login(r.record, 'dimitri', PW, NOW)).ok, false, 'ancien mot de passe refusé');
  const reuse = await Auth.resetWithCode(r.record, 'dimitri', recoveryCode, 'Encore2026pass', NOW, FAST);
  assert.equal(reuse.ok, false, 'ancien code inutilisable');
});

test('réinitialisation : mauvais code compté comme échec', async () => {
  const { record } = await admin();
  const r = await Auth.resetWithCode(record, 'dimitri', 'AAAA-BBBB-CCCC-DDDD', 'Nouveau2026pass', NOW, FAST);
  assert.equal(r.ok, false);
  assert.equal(r.record.failures, 1);
});

test('réinitialisation : nouveau mot de passe faible refusé', async () => {
  const { record, recoveryCode } = await admin();
  const r = await Auth.resetWithCode(record, 'dimitri', recoveryCode, 'faible', NOW, FAST);
  assert.equal(r.ok, false);
  assert.match(r.error, /10 caractères/);
});

test('changement de mot de passe et régénération du code', async () => {
  const { record, recoveryCode } = await admin();
  assert.equal((await Auth.changePassword(record, 'faux', 'Autre2026pass', NOW, FAST)).ok, false);
  const c = await Auth.changePassword(record, PW, 'Autre2026pass', NOW, FAST);
  assert.equal(c.ok, true);
  assert.equal((await Auth.login(c.record, 'dimitri', 'Autre2026pass', NOW)).ok, true);
  const g = await Auth.regenerateRecoveryCode(c.record, 'Autre2026pass', NOW, FAST);
  assert.equal(g.ok, true);
  assert.equal((await Auth.resetWithCode(g.record, 'dimitri', recoveryCode, 'Fin2026passok', NOW, FAST)).ok, false);
  assert.equal((await Auth.resetWithCode(g.record, 'dimitri', g.recoveryCode, 'Fin2026passok', NOW, FAST)).ok, true);
});

test('session : expiration après 30 min d\'inactivité, prolongée par l\'activité', () => {
  const s = Auth.newSession(NOW);
  assert.ok(Auth.sessionValid(s, NOW + 29 * 60000));
  assert.ok(!Auth.sessionValid(s, NOW + 31 * 60000));
  const t = Auth.touchSession(s, NOW + 20 * 60000);
  assert.ok(Auth.sessionValid(t, NOW + 45 * 60000));
  assert.equal(Auth.touchSession(s, NOW + 31 * 60000), null);
});

test('utilitaires : force, comparaison, validation', () => {
  assert.equal(Auth.passwordStrength(''), 0);
  assert.ok(Auth.passwordStrength('Quotas2026!okLong') >= 3);
  assert.ok(Auth.safeEqual('abc', 'abc'));
  assert.ok(!Auth.safeEqual('abc', 'abd'));
  assert.ok(!Auth.safeEqual('abc', 'abcd'));
  assert.ok(!Auth.validateRecord({ v: 1 }));
  assert.equal(Auth.normalizeCode('ab cd-ef'), 'ABCDEF');
});

test('itérations de production >= 310 000', () => {
  assert.ok(Auth.ITERATIONS >= 310000);
});
