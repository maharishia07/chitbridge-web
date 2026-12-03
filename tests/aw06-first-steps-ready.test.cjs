/* tests/aw06-first-steps-ready.test.cjs — AW-06 (walk 3 Dec 2026, sit-au, Home after register): "Start here" offered 2 "Add what you sell" and 3 "Make the first bill",
 * both marked "Not ready yet", to a new shop. The first steps are the first three READY entries of the one list (the shell's readyAt over manifest.json `ready`).
 * HAND: the real manifest (catalogue and till ready:false, accounts and bank ready:true) → shop · accounts · bank. Both directions: when the till and catalogue are
 * ready the sell steps come back (shop · catalogue · till). GUARD: undo the readiness filter and the first run (real manifest) shows catalogue again: red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sb = { tx: (s) => s };
sb.window = sb;
vm.createContext(sb);
vm.runInContext(read('public/app/home2.js'), sb);
const manifest = JSON.parse(read('public/app/manifest.json'));
const shell = { readyAt: (entry) => !!entry && entry.ready !== false };
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const ids = (m) => sb.CBHome2.firstSteps({ shell, manifest: m }).map((step) => step.id).join(',');

ok('the manifest as shipped: no step is a not-ready page', () => {
  const steps = sb.CBHome2.firstSteps({ shell, manifest });
  assert.strictEqual(steps.length, 3);
  steps.forEach((step) => assert.notStrictEqual(step.entry.ready, false, step.id + ' is not ready'));
});
ok('catalogue and till not ready → Your business · Switch on your books · Add a bank statement', () => {
  const entries = manifest.entries.map((entry) => (entry.id === 'till' || entry.id === 'catalogue' ? Object.assign({}, entry, { ready: false }) : entry));
  assert.strictEqual(ids({ entries }), 'shop,accounts,bank');
});
ok('the other direction: till and catalogue ready → the sell steps come back first', () => {
  const entries = manifest.entries.map((entry) => (entry.id === 'till' || entry.id === 'catalogue' ? Object.assign({}, entry, { ready: true }) : entry));
  assert.strictEqual(ids({ entries }), 'shop,catalogue,till');
});
ok('a step with no entry or no route is skipped, never drawn empty', () => {
  assert.strictEqual(ids({ entries: [{ id: 'shop', route: '/settings.html#/shop' }, { id: 'bank' }] }), 'shop');
});
console.log(n + ' passed');
