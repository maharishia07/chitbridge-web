'use strict';
/* e2e/lib/box-signin.cjs - the small api client a walk needs to MAKE a shop on a SIT box from inside the box's browser container (19 Dec 2026, cov-linkage-1219).
 * OWNS      box(base, codeOf) -> { raw(server, method, path, token, body), signIn(server, email) -> { token, get, put, post } }: the same three calls toolset/sitfull/lib.cjs gives a walk on the laptop, over plain fetch against the box's own address.
 * CALLED BY e2e/walk-circle-fresh.cjs (READY shop path, when TC is set) and e2e/circle-tour-cov.cjs. The laptop path (toolset/sitfull/lib.cjs, ~/.cb-sit-users.json) stays the fallback; CB_SITFULL_LIB names another copy.
 * RULE      the tester code arrives through env TC (read from the api container by the runner), is never printed, and one device id is used for the whole run (else 401 DEVICE_MISMATCH).
 */
module.exports = function box(base, codeOf) {
  const device = () => process.env.CB_DEVICE_ID || 'boxwalk-device-0001';
  async function raw(_server, method, p, token, body, headers) {
    try {
      const res = await fetch(base + p, { method, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': device() }, token ? { authorization: 'Bearer ' + token } : {}, headers || {}), body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text(); let parsed = null; try { parsed = JSON.parse(text); } catch (_) { parsed = { _text: text.slice(0, 200) }; }
      return { status: res.status, body: parsed, ok: res.status < 300 };
    } catch (failure) { return { status: 0, body: { error: String(failure && failure.message) }, ok: false }; }
  }
  const client = (server, token) => ({ token, get: (p) => raw(server, 'GET', p, token), put: (p, b) => raw(server, 'PUT', p, token, b), post: (p, b) => raw(server, 'POST', p, token, b) });
  async function signIn(server, email) {
    await raw(server, 'POST', '/api/signin/ask', null, { email, mode: 'login' });
    const v = await raw(server, 'POST', '/api/signin/verify', null, { email, mode: 'login', otp: codeOf() });
    if (!(v.ok && v.body && v.body.token)) throw new Error('sign-in refused ' + server + ' ' + email + ' (verify ' + v.status + ' ' + JSON.stringify(v.body).slice(0, 120) + ')');
    return client(server, v.body.token);
  }
  return { raw, signIn };
};
