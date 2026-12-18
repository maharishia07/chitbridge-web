/* tests/bank-wrong-account-1218.test.cjs - walk bank-fable-1217 row 34 (18 Dec 2026): "Not this account?" under Details on the month summary did nothing (it only knew the old load form's button, which the summary does not draw).
 * HAND-COMPUTED: old form present and closed -> bankChange(button) once; old form present and open -> nothing (no toggle shut); no old form -> the Add a statement page opens once.
 * OWNS the proof of bankChangeOpen (cap-bank.js).   CARD 16-finance/bank-reconciliation */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8');
const from = src.indexOf('function bankChangeOpen'), code = src.slice(from, src.indexOf('\n}\n', from) + 3);
const run = (button, openForm, hasAdd) => {
  const calls = [];
  const ctx = { document: { querySelector: (sel) => (sel.indexOf('bank-change') >= 0 ? button : sel.indexOf('bk-open') >= 0 ? openForm : null) }, bankChange: (b) => calls.push('change'), bankHomeShow: () => calls.push('home'), calls };
  if (hasAdd) ctx.bankAddOpen = () => calls.push('add');
  vm.createContext(ctx);
  vm.runInContext(code + ';bankChangeOpen();', ctx);
  return calls;
};
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('old form present and closed: it opens (as before)', () => assert.deepStrictEqual(run({}, null, true), ['change']));
ok('old form present and open: nothing toggles shut', () => assert.deepStrictEqual(run({}, {}, true), []));
ok('no old form (the summary): the Bank home is shown, then the Add a statement page opens', () => assert.deepStrictEqual(run(null, null, true), ['home', 'add']));
ok('no old form and no Add page: nothing happens, nothing throws', () => assert.deepStrictEqual(run(null, null, false), []));
console.log('\n' + pass + ' passed');
