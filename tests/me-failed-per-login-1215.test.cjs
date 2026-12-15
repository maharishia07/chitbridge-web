// @guard
/**
 * tests/me-failed-per-login-1215.test.cjs - ME-FAILED-SILENT-1: CBAvatar.meFailed() belongs to the LOGIN whose /me read failed.
 *   user 1's /me gives no answer -> meFailed() is true for user 1; the page signs in user 2 (a new token, no reload) -> meFailed() is false for user 2
 *   (user 2 is never told about user 1's failed read); user 1 back in -> still failed until a /me answers.
 * No browser: a stand-in document, storage and fetch. Run: node tests/me-failed-per-login-1215.test.cjs
 */
'use strict';
const path = require('path');
const assert = require('assert');
const FILE = path.join(__dirname, '..', 'public', 'app', 'avatar.js');
const FS = require('fs');

function store() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => Array.from(m.keys())[i], get length() { return m.size; } };
}
function page(status) {
  const el = () => ({ style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, setAttribute() {}, removeAttribute() {}, classList: { add() {}, toggle() {} } });
  const g = { localStorage: store(), sessionStorage: store(), sent: [] };
  g.document = { documentElement: el(), addEventListener() {}, dispatchEvent() {}, getElementById: () => null, createElement: el, head: { appendChild() {} } };
  g.getComputedStyle = () => ({ getPropertyValue: () => '', fontSize: '16px' });
  g.location = { href: 'http://x/home.html', reload() {}, replace() {} };
  g.URL = URL; g.setTimeout = (fn) => { fn(); return 1; }; g.clearTimeout = () => {};
  g.addEventListener = () => {};
  g.CustomEvent = function (type, init) { this.type = type; this.detail = init && init.detail; };
  g.CBScreen = { APP_THEMES: { cream: { name: 'Cream', vars: {} } } };
  g.fetch = () => Promise.resolve({ ok: status === 200, status, json: () => Promise.resolve({ data: { entity: { country: 'AU' } } }) });
  if (typeof globalThis.esc !== 'function') require('vm').runInThisContext(FS.readFileSync(path.join(path.dirname(FILE), 'helpers.js'), 'utf8'));
  new Function('window', 'localStorage', 'document', FS.readFileSync(FILE, 'utf8')).call(g, g, g.localStorage, g.document);
  return g;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const signIn = (g, token) => g.localStorage.setItem('cb_sess', JSON.stringify({ token }));

(async () => {
  let fail = 0;
  const check = async (what, fn) => { try { await fn(); console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n       ' + (e && e.message || e)); } };
  await check('user 1 /me fails: meFailed true for user 1, false for user 2 (a new token, same page); true again for user 1', async () => {
    const g = page(500);
    signIn(g, 'tok-user-one');
    g.CBAvatar.mount({ innerHTML: '', querySelector: () => null, contains: () => false }, { apiBase: 'http://api', token: 'tok-user-one', person: true, pull: true });
    await tick(); await tick();
    assert.strictEqual(g.CBAvatar.meFailed(), true, 'user 1: the read gave no answer');
    signIn(g, 'tok-user-two');
    assert.strictEqual(g.CBAvatar.meFailed(), false, 'user 2 has not been asked yet: never told about user 1\'s failed read');
    signIn(g, 'tok-user-one');
    assert.strictEqual(g.CBAvatar.meFailed(), true, 'user 1 again: still the failed login');
  });
  process.exitCode = fail ? 1 : 0;
})();
