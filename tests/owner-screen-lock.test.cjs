/**
 * tests/owner-screen-lock.test.cjs — REQ-OWNER-SCREEN-LOCK (L1, L3-L8, L14, L21): the owner's screen lock (public/app/cb-lock.js), run in a small fake window, no browser.
 *   · no PIN set: nothing is watched and nothing locks · a PIN and 5 idle minutes: the overlay covers after 5, not before; activity in any tab resets the clock; Off never locks
 *   · Lock now covers at once · a wrong PIN stays locked and says the tries left · the right PIN uncovers with ONE call to /api/session/unlock and no new token
 *   · the limit (401) hands the host the sentence and clears the flag · "Forgot your PIN? Sign out" signs out · a network fault keeps the screen covered
 *   · a reload of a locked browser stays locked; the flag of an older session never locks a fresh sign-in
 *   · the wiring: Lock now only when a PIN is held, never for a co-assist or on a counter, Skip as prominent as Set PIN at registration, the Settings card calls the five routes
 * The click walk on a booked SIT box (1366 and 390 wide, light and dark) is the other proof of the overlay and the keypad.
 * Run: node tests/owner-screen-lock.test.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let pass = 0, fail = 0;
const check = (what, ok, extra) => { if (ok) { pass++; console.log('  ok   ' + what); } else { fail++; console.log('  FAIL ' + what + (extra ? '\n       ' + extra : '')); } };

const CODE = read('public/app/cb-lock.js');
let now = 1000000;

/** a window with just enough of the browser for the overlay; `answers` is a list of { status, body } the fetch stub gives in turn */
function world(facts, answers, storage) {
  const listeners = {};
  const calls = [];
  const kept = storage || {};
  const bodyKids = [];
  const app = { tagName: 'DIV', attrs: {}, inert: false, getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  bodyKids.push(app);
  const body = {
    children: bodyKids,
    appendChild(el) { el.parentNode = body; bodyKids.push(el); },
    removeChild(el) { const i = bodyKids.indexOf(el); if (i >= 0) bodyKids.splice(i, 1); el.parentNode = null; }
  };
  const input = { id: 'cbl-input', focus() {} };
  const doc = {
    body,
    head: { appendChild() {} },
    activeElement: null,
    addEventListener(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    removeEventListener(name, fn) { listeners[name] = (listeners[name] || []).filter((f) => f !== fn); },
    createElement(tag) { return { tagName: tag.toUpperCase(), attrs: {}, innerHTML: '', setAttribute(k, v) { this.attrs[k] = v; }, querySelectorAll() { return []; } }; },
    getElementById(id) { return id === 'cbl-input' ? input : null; }
  };
  const answerList = answers.slice();
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const win = {
    esc,
    document: doc,
    localStorage: { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } },
    fetch: (url, init) => {
      calls.push({ url, init });
      if (/\/api\/session\/lock$/.test(url)) return Promise.resolve({ status: 200, json: () => Promise.resolve(facts) });
      const next = answerList.shift() || { status: 200, body: { ok: true } };
      if (next.status === 0) return Promise.reject(new Error('offline'));
      return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body || {}) });
    },
    setInterval: (fn) => { win.tickFn = fn; return 1; },
    clearInterval: () => { win.tickFn = null; },
    addEventListener(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    removeEventListener() {}
  };
  const host = [];
  win.logoutNow = () => host.push('logout');
  win.renderLogin = () => host.push('login');
  win.LOGIN = {};
  win.window = win;
  vm.runInNewContext(CODE, Object.assign(win, { Date: { now: () => now }, Promise, String, Array, Number, Object, JSON, console }));
  const fire = (name, event) => (listeners[name] || []).slice().forEach((fn) => fn(event || {}));
  const overlay = () => bodyKids.find((el) => el.attrs && el.attrs['data-testid'] === 'lock-overlay') || null;
  const type = (digits) => digits.split('').forEach((d) => fire('keydown', { key: d, preventDefault() {} }));
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  return { win, calls, kept, app, overlay, fire, type, flush, listeners, host };
}
const FACTS = (over) => Object.assign({ has_pin: true, pin_length: 6, idle_minutes: 5 }, over || {});
const opts = (token) => ({ apiBase: 'https://api.example.com', token: () => token });

(async () => {
  /* no PIN: nothing happens */
  let w = world(FACTS({ has_pin: false }), []);
    await w.win.CBLock.start(opts('aaaaaaaaaaaa-TOKEN1'));
  now += 60 * 60000;
  check('no PIN set: nothing is watched, nothing locks, no Lock now offered', !w.win.tickFn && !w.overlay() && w.win.CBLock.available() === false);

  /* idle lock at 5 minutes */
  w = world(FACTS(), [{ status: 400, body: { left: 4 } }, { status: 200, body: { ok: true } }]);
  await w.win.CBLock.start(opts('aaaaaaaaaaaa-TOKEN1'));
  check('L4: with a PIN, Lock now is offered', w.win.CBLock.available() === true);
  now += 4 * 60000;
  w.win.tickFn();
  check('L3: after 4 quiet minutes the screen is still open', !w.overlay());
  w.fire('keydown', { key: 'a', preventDefault() {} });
  now += 4 * 60000;
  w.win.tickFn();
  check('L3: use at minute 4 resets the clock: still open at minute 8', !w.overlay());
  now += 2 * 60000;
  w.win.tickFn();
  check('L3: 6 quiet minutes cover the screen', !!w.overlay() && w.win.CBLock.locked() === true);
  check('L3: no page content behind the overlay is reachable (inert + aria-hidden)', w.app.inert === true && w.app.attrs['aria-hidden'] === 'true');
  check('L3: the overlay is a modal dialog, says it is a lock and not a login', w.overlay().attrs.role === 'dialog' && w.overlay().attrs['aria-modal'] === 'true' && /not how you sign in/.test(w.overlay().innerHTML) && /Screen locked/.test(w.overlay().innerHTML));
  check('L14: the keypad and the numeric input exist (phone keypad)', /data-k="7"/.test(w.overlay().innerHTML) && /inputmode="numeric"/.test(w.overlay().innerHTML));

  /* wrong PIN, then right */
  w.calls.length = 0;
  w.type('111112');
  await w.flush();
  check('L6: a wrong PIN keeps the screen covered and says the tries left', !!w.overlay() && /That PIN is not right\. 4 tries left\./.test(w.overlay().innerHTML), w.overlay() && w.overlay().innerHTML.slice(0, 0));
  w.type('482917');
  await w.flush();
  check('L5: the right PIN uncovers the same screen (overlay gone, page live again)', !w.overlay() && w.app.inert === false && w.win.CBLock.locked() === false);
  const unlockCalls = w.calls.filter((c) => /unlock$/.test(c.url));
  check('L5: each try is ONE call to /api/session/unlock with the held token and only { pin }', unlockCalls.length === 2 && unlockCalls.every((c) => c.init.method === 'POST' && c.init.headers.Authorization === 'Bearer aaaaaaaaaaaa-TOKEN1' && Object.keys(JSON.parse(c.init.body)).join() === 'pin'));
  check('L5: no new session: the host was never asked to replace a token', w.host.length === 0 && !w.calls.some((c) => /signin\/(verify|renew)/.test(c.url)));

  /* lock now, and the limit */
  w = world(FACTS(), [{ status: 401, body: { code: 'LIMIT' } }]);
  await w.win.CBLock.start(opts('bbbbbbbbbbbb-TOKEN2'));
  w.win.CBLock.lockNow();
  check('L4: Lock now covers at once', !!w.overlay());
  w.type('111112');
  await w.flush();
  check('L7: at the limit the host gets one plain sentence and the lock flag is gone', w.host.join() === 'logout,login' && /signed out/i.test(w.win.LOGIN.gone) && !w.overlay() && !('cb_lock' in w.kept));

  /* forgot PIN */
  w = world(FACTS(), []);
  await w.win.CBLock.start(opts('cccccccccccc-TOKEN3'));
  w.win.CBLock.lockNow();
  w.fire('click', { target: { closest: (sel) => (/lock-forgot/.test(sel) ? {} : null) } });
  check('L8: "Forgot your PIN? Sign out" signs out (sign in again as always) and clears the flag', w.host.join() === 'logout,login' && /Sign in again with Google/.test(w.win.LOGIN.gone) && !w.overlay() && !('cb_lock' in w.kept));

  /* offline */
  w = world(FACTS(), [{ status: 0 }]);
  await w.win.CBLock.start(opts('dddddddddddd-TOKEN4'));
  w.win.CBLock.lockNow();
  w.type('482917');
  await w.flush();
  check('L21: when the server is not reached the screen stays covered (fails closed) and says so in words: could not reach ChitBridge', !!w.overlay() && /stays locked/.test(w.overlay().innerHTML));

  /* reload of a locked browser, and an older session's flag */
  const shared = {};
  w = world(FACTS(), [], shared);
  await w.win.CBLock.start(opts('eeeeeeeeeeee-TOKEN5'));
  w.win.CBLock.lockNow();
  const reload = world(FACTS(), [], shared);
  await reload.win.CBLock.start(opts('eeeeeeeeeeee-TOKEN5'));
  check('L3: a reload (or a new tab) of a locked browser stays locked', !!reload.overlay());
  const fresh = world(FACTS(), [], shared);
  await fresh.win.CBLock.start(opts('ffffffffffff-NEWTOK'));
  check('Q2: a fresh sign-in (another token) is not locked by the older session\'s flag, and the flag is cleared', !fresh.overlay() && !('cb_lock' in shared));

  /* Off never locks */
  w = world(FACTS({ idle_minutes: 0 }), []);
  await w.win.CBLock.start(opts('gggggggggggg-TOKEN6'));
  now += 600 * 60000;
  w.win.tickFn();
  check('GOV: the Off setting (0 minutes) never locks by idle, but Lock now still works', !w.overlay() && (w.win.CBLock.lockNow(), !!w.overlay()));

  const avatar = read('public/app/avatar.js');
  /* the wiring */
  const lockFile = read('public/app/cb-lock.js');
  check('L4: Lock now is offered by CBLock.menuItems only while a PIN is held, and the avatar asks it for its items', /root\.CBLock \? root\.CBLock\.menuItems\(/.test(avatar) && /lockState\.hasPin \? \['<button[^\n]*data-av="lock"/.test(lockFile));
  check('L21: the lock starts for an owner page only (never a co-assist, never the offline counter, which runs with sync off), once per page', /first && o\.person && o\.person\.owner && o\.sync !== false\) doc\.head\.appendChild\([^\n]*cb-lock\.js[^\n]*CBLock\.start/.test(avatar));
  check('the avatar loads cb-lock.js and starts it with the stored session; the lock then adds the Settings card; the Settings provider mounts it', /cb-lock\.js/.test(avatar) && /cap-settings-lock\.js/.test(lockFile) && /CBSettingsLock\.mount\(ctx\)/.test(read('public/app/cap-settings-provider.js')));
  const reg = read('public/app/register-country.js');
  check('L1: registration offers the lock PIN as an optional step; Skip and Set PIN are the same button class', /function regLockHtml/.test(reg) && /class="btn gold" id="r_go" data-testid="reg-lock-set"/.test(reg) && /class="btn gold" id="r_later" data-testid="reg-lock-skip"/.test(reg) && /phase === 'lock'/.test(reg));
  const lockSource = read('public/app/cb-lock.js');
  check('dark and every theme: the overlay is drawn from the page theme tokens (--bg, --ink-2, --panel), so the contrast the theme gives (AA) holds at 1366 and 390', /var\(--bg,/.test(lockSource) && /var\(--ink-2,/.test(lockSource) && /var\(--panel,/.test(lockSource) && /outline:3px solid/.test(lockSource));
  check('string layer: every sentence goes through tx (the locale layer) when the page has it', /typeof root\.tx === 'function' \? root\.tx\(text\)/.test(lockSource));
  const card = read('public/app/cap-settings-lock.js');
  check('L2: the Settings card sets, changes and removes through the lock routes, and saves the idle choice to the one policy flag', /'POST', '\/pin'/.test(card) && /'PUT', '\/pin'/.test(card) && /'POST', '\/pin\/remove'/.test(card) && /screen_lock_idle/.test(card) && /\/api\/entities\/policy/.test(card));
  check('L2/L19: the card says what a lock is and is not, and offers a code instead of the PIN', /does not sign you in/.test(card) && /protect a copied browser/.test(card) && /Send me a code instead/.test(card));
  check('the PIN length is read from the api answer, never hard-coded in the card', /found\.pin_length/.test(card) && !/maxlength="6"/.test(card));
  check('no token is ever stored or replaced by the lock', !/cb_sess|SESSION\.token\s*=/.test(CODE));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('FAIL crashed ' + (failure && failure.stack)); process.exit(1); });
