/**
 * sheet-back-untouched.test.cjs - walk 14 Dec row 25 (popup half): the browser Back with a popup open and nothing typed in it closes the popup and keeps the page.
 * OWNS      the proof, on the real public/app/sheet-dialog.js in a vm, that Back (popstate) with an untouched popup closes it, holds the page's own router and puts the page's
 *           address back; that with no popup it does nothing; that the question box (cb_confirm) is not closed this way. Fails when closeUntouched is removed (the popup stays, the page leaves).
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 * FLOW      WALK-2026-12-14 row 25 / 55 · e2e/walk-leave-sweep.cjs is the browser twin
 *   node e2e/sheet-back-untouched.test.cjs
 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
let fail = 0;
const t = (name, ok, why) => { console.log((ok ? '  ok  ' : '  FAIL') + ' ' + name + (ok ? '' : ' - ' + why)); if (!ok) fail++; };

/** the real sheet-dialog.js in a sandbox window; returns its popstate listener and what it pushed to the history */
function load(dialogs, withNavigation) {
  const pushed = [], listeners = {};
  const doc = { documentElement: {}, addEventListener() {}, querySelectorAll: (sel) => (sel === 'dialog[open]' ? dialogs : []) };
  const sb = { document: doc, MutationObserver: function () { this.observe = () => {}; }, console, Date, setTimeout, clearTimeout };
  sb.window = sb;
  sb.history = { state: null, pushState: (...a) => pushed.push(a) };
  sb.location = { href: 'https://shop.example.com/accounts.html#home' };
  sb.addEventListener = (name, fn) => { listeners[name] = fn; };
  if (withNavigation) sb.navigation = { addEventListener: (name, fn) => { listeners['nav-' + name] = fn; } };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'sheet-dialog.js'), 'utf8'), sb);
  return { pushed, popstate: listeners.popstate, navigate: (type) => listeners['nav-navigate']({ navigationType: type }) };
}
const popup = (id) => ({ id, closed: false, _cbHref: 'https://shop.example.com/accounts.html#todo', matches: () => true, close() { this.closed = true; } });
const backEvent = () => ({ stopped: false, stopImmediatePropagation() { this.stopped = true; } });

{
  const d = popup('acc_sheet'); const w = load([d]); const e = backEvent();
  w.popstate(e);
  t('Back with an untouched popup closes it', d.closed === true, 'popup still open');
  t('and the page does not see that Back', e.stopped === true, 'the event went on to the page router');
  t('and the page address is put back where the popup opened', w.pushed.length === 1 && w.pushed[0][2].endsWith('#todo'), JSON.stringify(w.pushed));
}
{
  const w = load([]); const e = backEvent();
  w.popstate(e);
  t('Back with no popup open is left to the page', !e.stopped && w.pushed.length === 0, 'it was held');
}
{
  const q = popup('cb_confirm'); const w = load([q]); const e = backEvent();
  w.popstate(e);
  t('the question box is not closed by this path', !q.closed, 'closed');
}
{
  const d = popup('acc_sheet'); const w = load([d], true); const e = backEvent();
  w.navigate('push'); w.popstate(e);
  t('a pushed #hash (the Accounts door, #books) is not a Back: popup left, address not reset', !d.closed && !e.stopped && w.pushed.length === 0, JSON.stringify(w.pushed));
  w.navigate('traverse'); w.popstate(backEvent());
  t('a real Back (traverse) still closes it', d.closed === true, 'popup still open');
}
process.exit(fail ? 1 : 0);
