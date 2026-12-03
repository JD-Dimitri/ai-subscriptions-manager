/*
 * AI Subscriptions Manager — authentification locale de l'espace Admin.
 * Aucun serveur : le mot de passe n'est jamais stocké, seulement une empreinte
 * PBKDF2-SHA256 salée. La réinitialisation passe par un code de récupération
 * (lui aussi stocké sous forme d'empreinte) affiché une seule fois.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AQMAuth = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const cryptoImpl = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle)
    ? globalThis.crypto
    : require('crypto').webcrypto;

  const ITERATIONS = 310000;
  const MAX_FREE_ATTEMPTS = 5;
  const BASE_LOCK_MS = 30 * 1000;
  const MAX_LOCK_MS = 15 * 60 * 1000;
  const SESSION_IDLE_MS = 30 * 60 * 1000;
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I

  /* ---------- Encodage ---------- */
  function toB64(buf) {
    const bytes = new Uint8Array(buf);
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s);
  }
  function randomBytes(n) { const a = new Uint8Array(n); cryptoImpl.getRandomValues(a); return a; }

  async function derive(secret, saltB64, iterations) {
    const enc = new TextEncoder();
    const salt = typeof Buffer !== 'undefined'
      ? new Uint8Array(Buffer.from(saltB64, 'base64'))
      : Uint8Array.from(atob(saltB64), c => c.charCodeAt(0));
    const key = await cryptoImpl.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
    const bits = await cryptoImpl.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
    return toB64(bits);
  }

  /** Comparaison à temps constant. */
  function safeEqual(a, b) {
    a = String(a); b = String(b);
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return diff === 0;
  }

  /* ---------- Règles ---------- */
  function normalizeUser(u) { return String(u || '').trim().toLowerCase(); }

  function validateUsername(u) {
    const n = normalizeUser(u);
    if (n.length < 3) return ['Identifiant : 3 caractères minimum.'];
    if (!/^[a-z0-9._@-]+$/.test(n)) return ['Identifiant : lettres, chiffres et . _ @ - uniquement.'];
    return [];
  }

  function validatePassword(pw, username) {
    const e = [];
    pw = String(pw || '');
    if (pw.length < 10) e.push('10 caractères minimum.');
    if (!/[a-zA-Z]/.test(pw)) e.push('Au moins une lettre.');
    if (!/[0-9]/.test(pw)) e.push('Au moins un chiffre.');
    if (username && normalizeUser(username).length >= 3 && pw.toLowerCase().includes(normalizeUser(username))) e.push('Ne doit pas contenir l\'identifiant.');
    return e;
  }

  /** Force indicative 0–4 pour la jauge de saisie. */
  function passwordStrength(pw) {
    pw = String(pw || '');
    let s = 0;
    if (pw.length >= 10) s++;
    if (pw.length >= 14) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/[0-9]/.test(pw) && /[^a-zA-Z0-9]/.test(pw)) s++;
    return Math.min(4, s);
  }

  function generateRecoveryCode() {
    const bytes = randomBytes(16);
    let out = '';
    for (let i = 0; i < 16; i++) {
      out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      if (i % 4 === 3 && i < 15) out += '-';
    }
    return out;
  }
  function normalizeCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  /* ---------- Compte admin ---------- */
  async function hashSecret(secret, iterations) {
    const salt = toB64(randomBytes(16));
    return { salt, hash: await derive(secret, salt, iterations || ITERATIONS), iter: iterations || ITERATIONS };
  }

  async function createAdmin(username, password, opts) {
    opts = opts || {};
    const errs = validateUsername(username).concat(validatePassword(password, username));
    if (errs.length) throw new Error(errs.join(' '));
    const recoveryCode = generateRecoveryCode();
    const record = {
      v: 1,
      username: normalizeUser(username),
      pw: await hashSecret(password, opts.iterations),
      rc: await hashSecret(normalizeCode(recoveryCode), opts.iterations),
      failures: 0, lastFailure: 0,
      createdAt: opts.now || Date.now(), updatedAt: opts.now || Date.now()
    };
    return { record, recoveryCode };
  }

  async function checkSecret(entry, secret) {
    return safeEqual(await derive(secret, entry.salt, entry.iter), entry.hash);
  }

  /** Durée de blocage restante (ms) après trop d'échecs. */
  function lockRemaining(record, now) {
    if (!record || record.failures < MAX_FREE_ATTEMPTS) return 0;
    const lock = Math.min(MAX_LOCK_MS, BASE_LOCK_MS * Math.pow(2, record.failures - MAX_FREE_ATTEMPTS));
    return Math.max(0, record.lastFailure + lock - now);
  }

  function withFailure(record, now) { return Object.assign({}, record, { failures: (record.failures || 0) + 1, lastFailure: now }); }
  function withSuccess(record) { return Object.assign({}, record, { failures: 0, lastFailure: 0 }); }

  /**
   * Tentative de connexion. Renvoie { ok, record, error, lockMs } ; `record`
   * mis à jour (compteur d'échecs) doit être sauvegardé par l'appelant.
   */
  async function login(record, username, password, now) {
    now = now || Date.now();
    if (!record) return { ok: false, record, error: 'Aucun compte admin.' };
    const lockMs = lockRemaining(record, now);
    if (lockMs > 0) return { ok: false, record, lockMs, error: 'Trop de tentatives.' };
    const userOk = safeEqual(normalizeUser(username), record.username);
    const pwOk = await checkSecret(record.pw, String(password || '')); // toujours calculé : pas de fuite par le temps
    if (userOk && pwOk) return { ok: true, record: withSuccess(record) };
    const r = withFailure(record, now);
    return { ok: false, record: r, lockMs: lockRemaining(r, now), error: 'Identifiant ou mot de passe incorrect.' };
  }

  /** Réinitialisation via code de récupération : nouveau mot de passe + nouveau code. */
  async function resetWithCode(record, username, code, newPassword, now, opts) {
    now = now || Date.now(); opts = opts || {};
    if (!record) return { ok: false, record, error: 'Aucun compte admin.' };
    const lockMs = lockRemaining(record, now);
    if (lockMs > 0) return { ok: false, record, lockMs, error: 'Trop de tentatives.' };
    const userOk = safeEqual(normalizeUser(username), record.username);
    const codeOk = await checkSecret(record.rc, normalizeCode(code));
    if (!(userOk && codeOk)) {
      const r = withFailure(record, now);
      return { ok: false, record: r, lockMs: lockRemaining(r, now), error: 'Identifiant ou code de récupération incorrect.' };
    }
    const errs = validatePassword(newPassword, record.username);
    if (errs.length) return { ok: false, record, error: errs.join(' ') };
    const recoveryCode = generateRecoveryCode();
    const updated = Object.assign(withSuccess(record), {
      pw: await hashSecret(newPassword, opts.iterations),
      rc: await hashSecret(normalizeCode(recoveryCode), opts.iterations),
      updatedAt: now
    });
    return { ok: true, record: updated, recoveryCode };
  }

  async function changePassword(record, currentPassword, newPassword, now, opts) {
    opts = opts || {};
    if (!(await checkSecret(record.pw, String(currentPassword || '')))) return { ok: false, record, error: 'Mot de passe actuel incorrect.' };
    const errs = validatePassword(newPassword, record.username);
    if (errs.length) return { ok: false, record, error: errs.join(' ') };
    return { ok: true, record: Object.assign({}, record, { pw: await hashSecret(newPassword, opts.iterations), updatedAt: now || Date.now() }) };
  }

  async function regenerateRecoveryCode(record, currentPassword, now, opts) {
    opts = opts || {};
    if (!(await checkSecret(record.pw, String(currentPassword || '')))) return { ok: false, record, error: 'Mot de passe actuel incorrect.' };
    const recoveryCode = generateRecoveryCode();
    return { ok: true, recoveryCode, record: Object.assign({}, record, { rc: await hashSecret(normalizeCode(recoveryCode), opts.iterations), updatedAt: now || Date.now() }) };
  }

  /* ---------- Session ---------- */
  function newSession(now) { return { exp: (now || Date.now()) + SESSION_IDLE_MS }; }
  function sessionValid(s, now) { return !!(s && s.exp > (now || Date.now())); }
  function touchSession(s, now) { return sessionValid(s, now) ? newSession(now) : null; }

  function validateRecord(r) {
    return !!(r && r.v === 1 && typeof r.username === 'string' && r.pw && r.pw.hash && r.pw.salt && r.rc && r.rc.hash);
  }

  return {
    ITERATIONS, MAX_FREE_ATTEMPTS, SESSION_IDLE_MS,
    validateUsername, validatePassword, passwordStrength, generateRecoveryCode, normalizeCode,
    createAdmin, login, resetWithCode, changePassword, regenerateRecoveryCode, lockRemaining,
    newSession, sessionValid, touchSession, validateRecord, safeEqual
  };
});
