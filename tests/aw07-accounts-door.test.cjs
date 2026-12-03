/* tests/aw07-accounts-door.test.cjs — AW-07 (walk 3 Dec 2026, sit-au): app.html#accounts opened the old developer shell (Build preview, RAIL/Task sidebar) for a new owner.
 * HAND: #accounts · #/accounts · #/app/accounts · #/app/ledger → the ONE ledger door (ledgerDoorClosed → /accounts.html); a bare screen word with a CB_HOMES row (#settings)
 * → that home through the ONE map; a word with no home (#nothing) and the app's own routes (#/network, #/app/task) are left to the app.
 * GUARD: run against app.html's own routeAppDoors; undo the fix and the #accounts row goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.html'), 'utf8').replace(/\r\n/g, '\n');
/** one top-level function of app.html, by name */
function fnText(name) {
  const at = html.indexOf('\nfunction ' + name + '(');
  assert.ok(at >= 0, name + ' is in app.html');
  const next = html.indexOf('\nfunction ', at + 10);
  return html.slice(at, next);
}
const homes = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'accounts-shell.js'), 'utf8');
const homesText = homes.slice(homes.indexOf('var CB_HOMES = {'), homes.indexOf('};', homes.indexOf('var CB_HOMES = {')) + 2);
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };

function routed(hash) {
  const sb = { SESSION: { token: 't', role: 'entity' }, UI: {}, went: null, door: null };
  sb.location = { replace: (to) => { sb.went = to; } };
  sb.ledgerDoorClosed = (view) => { sb.door = view || ''; };
  sb.routeAppPopups = () => false;
  sb.uk = (k) => k;
  sb.localStorage = { setItem() {} };
  sb.window = { addEventListener() {} }; /* app.html wires route() to hashchange right after routeAppDoors */
  sb.route = () => {};
  vm.createContext(sb);
  vm.runInContext(homesText + '\n' + fnText('routeMovedDoors') + '\n' + fnText('routeAppDoors'), sb);
  const handled = sb.routeAppDoors(hash);
  return { handled, went: sb.went, door: sb.door, nav: sb.UI.nav };
}

['#accounts', '#/accounts', '#/app/accounts', '#/app/ledger'].forEach((hash) =>
  ok(hash + ' → the ledger door (accounts.html), never the developer shell', () => {
    const r = routed(hash);
    assert.ok(r.handled && r.door === '', JSON.stringify(r));
  })
);
ok('#/app/accounts/daybook keeps its view on the way', () => assert.strictEqual(routed('#/app/accounts/daybook').door, 'daybook'));
ok('#settings → its home in CB_HOMES', () => {
  const r = routed('#settings');
  assert.ok(r.handled && r.went === '/settings.html', JSON.stringify(r));
});
ok('a word with no home, and the app\'s own routes, are left alone', () => {
  assert.strictEqual(routed('#nothing').handled, false);
  assert.strictEqual(routed('#/network').handled, false);
  const task = routed('#/app/task');
  assert.ok(task.handled === false && task.nav === 'task', JSON.stringify(task));
});
console.log(n + ' passed');
