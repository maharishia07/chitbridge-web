/**
 * tests/signin-ui-connect.test.cjs — SSO P1b rows 6 and 7 on the sign-in state machine (public/app/signin-ui.js), no browser.
 * Row 6: staff who must set a PIN spend the provider ticket when the code is proved, not only after the PIN.
 * Row 7: a refused connect (the shop does not accept the provider) keeps the host on the page for a moment so the words are seen.
 *
 * Run: node tests/signin-ui-connect.test.cjs
 */
'use strict';
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
globalThis.window = globalThis;
globalThis.CBSignin = globalThis.CBSignin || {};
require(path.join(ROOT, 'public', 'engine', 'signin.js'));
require(path.join(ROOT, 'public', 'app', 'signin-more-ways.js'));
require(path.join(ROOT, 'public', 'app', 'signin-session.js'));
require(path.join(ROOT, 'public', 'app', 'signin-ui.js'));
const E = globalThis.CBSignin;

let pass = 0, fail = 0;
const it = (what, fn) => Promise.resolve().then(fn).then(() => { pass++; console.log('  ok  ' + what); }, (e) => { fail++; console.log('  FAIL ' + what + '\n       ' + (e && e.message || e)); });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = (kind) => b64({ alg: 'none' }) + '.' + b64({ iat: 1, exp: 2, identity_id: 'x', identity_type: kind, display_name: 'Person' }) + '.x';
const ticket = 'T'.repeat(43);
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

/** the stand-in api: one person holding athi@mayur.test; `kind` decides whether the proof ends in a PIN step; `refuse` is the connect answer */
function standIn(kind, refuse) {
  const calls = [];
  const post = async (p, body, tok) => {
    calls.push({ path: p, body, tok });
    if (p === '/api/signin/provider/handoff') return { status: 200, body: { step: 'connect', ticket, provider: 'google', label: 'Google', hint: { email: 'athi@mayur.test', name: 'Athi', verified: true } } };
    if (p === '/api/signin/ask') return { status: 200, body: { need: 'pin_or_code' } };
    if (p === '/api/signin/verify') {
      return { status: 200, body: Object.assign({ token: token(kind), identity: { identity_id: 'x', display_name: 'Person', identity_type: kind, bridge_id: 'B' } }, kind === 'actor' ? { requires_pin_setup: true } : {}) };
    }
    if (p === '/api/signin/provider/connect') return refuse ? { status: 403, body: { code: 'SIGNIN_PROVIDER_NOT_ACCEPTED', detail: 'This business does not accept Google sign-in.' } } : { status: 200, body: { ok: true } };
    return { status: 404, body: {} };
  };
  return { post, calls };
}
const spends = (api) => api.calls.filter((c) => c.path === '/api/signin/provider/connect').length;

(async () => {
  console.log('\nsignin-ui-connect · P1b rows 6 and 7');
  await it('row 6: staff who must set a PIN spend the ticket at the proof (a PIN step follows, the link is already asked for)', async () => {
    const api = standIn('actor', false);
    const m = E.machine({ surface: 'test' }, { post: api.post, store: store() });
    await m.providerHandoff('CODE-NEW');
    await m.verify('123456');
    await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(m.state().at, 'setpin', 'the PIN step follows');
    assert.strictEqual(spends(api), 1, 'the link was asked for at the proof');
  });
  await it('row 7: a refused connect keeps the host on the page, so the refusal words are seen; onIn fires only after', async () => {
    const api = standIn('entity', true);
    let went = 0;
    const m = E.machine({ surface: 'test', onIn: () => { went++; } }, { post: api.post, store: store() });
    await m.providerHandoff('CODE-NEW');
    await m.verify('123456');
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(went, 0, 'the host has not left: the words are on screen');
    assert.ok(/does not accept Google/.test(m.state().why), m.state().why);
  });
  await it('an accepted connect hands on at once (no waiting)', async () => {
    const api = standIn('entity', false);
    let went = 0;
    const m = E.machine({ surface: 'test', onIn: () => { went++; } }, { post: api.post, store: store() });
    await m.providerHandoff('CODE-NEW');
    await m.verify('123456');
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(went, 1);
  });
  console.log('\n' + (pass + fail) + ' checks · ' + pass + ' passed · ' + fail + ' failed\n');
  process.exit(fail ? 1 : 0);
})();
