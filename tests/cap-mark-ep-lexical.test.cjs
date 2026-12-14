/**
 * tests/cap-mark-ep-lexical.test.cjs — 14 Dec 2026 (circle P1, second cause): accounts.html declares `const EP = {}` (a script-scope binding, NOT window.EP).
 * cap-mark.js ensureEP() only looked at root.EP, so on that page the mark doors (marksRead, marksSet) were never added and a press on Checked / Ask a question
 * threw "no endpoint marksSet" inside api(): nothing sent, "Not saved. Nothing was changed." (seen on sit-grund, auditor seat, real browser).
 * The pin: load cap-mark.js in a context whose EP is a lexical const, press Checked, and the call goes out under the key marksSet with the row registered.
 * Run: node tests/cap-mark-ep-lexical.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
async function run(src) {
  const doc = { hidden: false, querySelectorAll: () => [], createElement: () => ({ setAttribute() {}, appendChild() {}, style: {} }), head: { appendChild() {} }, body: {}, documentElement: {}, addEventListener() {} };
  const root = { tx: (s) => s, document: doc, addEventListener() {}, setInterval: () => 1, clearInterval() {}, esc: (s) => String(s), toast() {} };
  root.window = root; root.globalThis = root; const ctx = vm.createContext(root);
  vm.runInContext('const EP = {};', ctx); /* the accounts.html shape: not a property of the global object */
  vm.runInContext('var sentKeys = []; function api(key) { sentKeys.push(key + ":" + (typeof EP[key])); return Promise.resolve({ marks: [{ subject_id: "e1", kind: "clear", class: "clear" }], actions: { set: { ok: true } } }); }', ctx);
  ['cap-mark-sheet.js', 'cap-mark.js'].forEach((f) => vm.runInContext(f === 'cap-mark.js' ? src : rd(f), ctx, { filename: f }));
  const ctl = root.CBMark.use({ adopter: 'acc.audit' });
  await ctl.set('e1', 'clear', '', null);
  return vm.runInContext('sentKeys', ctx).slice();
}
(async () => {
  const keys = await run(rd('cap-mark.js'));
  assert.ok(keys.length >= 1 && keys[0] === 'marksSet:object', 'the press is sent under marksSet with its row registered, got ' + JSON.stringify(keys));
  let red = false;
  try { assert.deepStrictEqual(await run(rd('cap-mark.js').replace("typeof EP !== 'undefined' && EP ? EP : root.EP", 'root.EP')), keys); } catch (_) { red = true; }
  assert.ok(red, 'MUTATION: looking only at root.EP goes red');
  console.log('cap-mark-ep-lexical: ok');
})().catch((e) => { console.error(e); process.exit(1); });
