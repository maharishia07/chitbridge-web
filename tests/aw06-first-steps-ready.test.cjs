/* tests/aw06-first-steps-ready.test.cjs — AW-06 (walk 3 Dec 2026, sit-au, Home after register): "Start here" offered 2 "Add what you sell" and 3 "Make the first bill",
 * both marked "Not ready yet", to a new shop. The first steps are the first three READY entries of the one list (the shell's readyAt over manifest.json `ready`).
 * HAND: the real manifest (catalogue and till ready:false, accounts and bank ready:true) → shop · accounts · bank. Both directions: when the till and catalogue are
 * ready the sell steps come back (shop · catalogue · till). GUARD: undo the readiness filter and the first run (real manifest) shows catalogue again: red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sb = { tx: (s) => s, esc: (s) => String(s == null ? '' : s) };
sb.window = sb;
vm.createContext(sb);
vm.runInContext(read('public/app/home2-first.js'), sb);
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
/* ACC-513 (walk 10 Dec): Start here still said "1 Add your business, 2 Switch on your books" after both were done. State comes from CBAvatar (the one /me reader Accounts uses). GUARD: undo stepDone and the ticks vanish / the card never hides: red. */
const home = (extra) => Object.assign({ shell, manifest }, extra);
const states = (country, ledger) => { sb.CBAvatar = { shopCountry: () => country, ledgerOn: () => ledger }; return sb.CBHome2First.states(home()); };
ok('ACC-513: business added + books on → both ticked, the next step is the bank statement', () => {
  const st = states('AU', true);
  assert.deepStrictEqual(st.rows.map((r) => r.step.id + ':' + r.done).join(','), 'shop:true,accounts:true,bank:false');
  assert.strictEqual(st.next.step.id, 'bank');
  const html = sb.CBHome2.firstRunHTML(home());
  assert.ok(/ix2-step-shop"[^>]*data-done="1"/.test(html) && /ix2-step-accounts"[^>]*data-done="1"/.test(html) && !/ix2-step-bank"[^>]*data-done/.test(html));
  assert.ok(/ix2-next"[^>]*>Next: Add a bank statement/.test(html));
  assert.ok(/ix2-step-bank"[^>]*class="next"/.test(html) && !/ix2-step-(shop|accounts)"[^>]*class="next"/.test(html), 'the next step is marked, the done ones are not');
});
ok('ACC-513: nothing done yet (no country, books off) → no tick, next is Add your business', () => {
  const st = states(null, false);
  assert.ok(st.rows.every((r) => !r.done));
  assert.strictEqual(st.next.step.id, 'shop');
});
ok('ACC-513: every shown step done → no next, the card hides (doFirst reads stepStates().next)', () => {
  sb.CBAvatar = { shopCountry: () => 'AU', ledgerOn: () => true };
  const only = { entries: manifest.entries.filter((e) => e.id === 'shop' || e.id === 'accounts') };
  assert.strictEqual(sb.CBHome2First.states({ shell, manifest: only }).next, null);
  assert.ok(read('public/app/home2.js').includes('!!root.CBHome2First.states(home).next'));
});
console.log(n + ' passed');
