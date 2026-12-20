/* tests/firm-parity-1211.test.cjs - firm-view parity (11 Dec 2026, walk WALK-2026-12-10e-circle-loop 'firm parity': FP-1, FP-3, P3 Accept).
 * HAND: invoice entry Cr 4000 Sales 30000 + Cr 2200 tax 3000 + Dr 1100 Debtors 33000 -> the sentence is "Counted as Sales A$300.00 Cr" (net of tax);
 *   a tax-only credit entry reads the CALLER's tax word ("VAT"), 'Tax' when none; an entry with no lines says nothing.
 * GUARD: the owner (cap-books.js, cap-daybook-view.js) and the firm (books-grant-list.js) read ONE helper (day-book-kind.js); no second copy of the sentence or the merge;
 *   the Ledgers door sits beside the other doors; the requests list opens rows waiting for me. Each fails when its source line is undone.
 * CARD 04-network/ACC-176-AUDITOR-GRANT */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8').replace(/\r\n/g, '\n');
const ctx = { tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), ui: { words: (english) => english, escape: (text) => text, style() {} }, CBLocale: { number: () => '1' } };
ctx.CBMoney = require('../public/engine/money.js');
vm.createContext(ctx);
['ui-field.js', 'ui-money.js'].forEach((name) => vm.runInContext(read(name) + (name === 'ui-money.js' ? '\nthis.CBUiMoney = CBUiMoney;' : ''), ctx)); /* the gist adds through CBUiMoney; each api line names its currency */
vm.runInContext(read('day-book-kind.js') + '\n;globalThis.G = dayBookGist; globalThis.C = dayBookCountedAs;', ctx);
const money = (m) => 'A$' + (m / 100).toFixed(2);
const inv = { lines: [{ code: '4000', name: 'Sales', currency: 'AUD', cr_minor: 30000 }, { code: '2200', name: 'GST payable', currency: 'AUD', cr_minor: 3000 }, { code: '1100', name: 'Debtors', currency: 'AUD', dr_minor: 33000 }] };
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
ok('invoice: Counted as Sales A$300.00 Cr', () => assert.strictEqual(ctx.C(inv, money), 'Counted as Sales A$300.00 Cr'));
ok('tax-only credit takes the caller tax word, else Tax', () => {
  const e = { lines: [{ code: '2205', name: 'x', currency: 'AUD', cr_minor: 500 }, { code: '1100', name: 'Debtors', currency: 'AUD', dr_minor: 500 }] };
  assert.strictEqual(ctx.C(e, money, 'VAT'), 'Counted as VAT A$5.00 Cr');
  assert.strictEqual(ctx.C(e, money), 'Counted as Tax A$5.00 Cr');
});
ok('no lines says nothing', () => assert.strictEqual(ctx.C({}, money), ''));
ok('owner and firm callers read the one helper, no copy', () => {
  const books = read('cap-books.js'), view = read('cap-daybook-view.js'), list = read('books-grant-list.js');
  assert.ok(/dayBookGist\(e, /.test(books));
  assert.ok(!/\.cr \+= /.test(books), 'cap-books.js keeps a copy of the gist merge');
  assert.ok(/root\.dayBookCountedAs\(entry/.test(view));
  assert.ok(!/txf\('Counted as/.test(view), 'cap-daybook-view.js keeps its own sentence');
  assert.ok(/gist: daybookGist/.test(list) && /root\.dayBookCountedAs\(entry/.test(list));
  assert.ok(/grantKit\.taxWord\(answer\)/.test(list) && /packWord\('taxName', read\.country\)/.test(read('books-grant-cells.js')), "the firm reads the tax word of the CLIENT's country through the ONE reader grantKit.taxWord (#1144; box finding: Tax instead of GST)");
});
ok('Ledgers door beside the other doors (button and phone line)', () => {
  const v = read('books-grant-view.js');
  assert.ok(/door: 'ledgers', id: 'bv_ledgers'/.test(v) && /value: '_ledgers'/.test(v) && /_ledgers: function \(\) \{ return openDoor\('ledgers'\)/.test(v));
  assert.ok(/bv_ledgers: function \(\) \{ openDoor\('ledgers'\)/.test(v), 'the button is wired when drawn (wireDoorButtons)');
});
ok('the firm Day book draws as the owner phone lines (view lines) so the gist shows', () => {
  assert.ok(/view: grantKit\.phone\(\) \? 'lines'/.test(read('books-grant-list.js')) && /grantKit\.phone = phone/.test(read('books-grant-view.js')));
});
ok('requests list opens the rows waiting for me', () => {
  const a = read('books-grant-asks.js');
  assert.ok(/openWaiting\(root\.CBList\.get\('books-asks'\)\)/.test(a) && /list\.open\(a\.edge_id, true\)/.test(a));
});
console.log(n + ' passed');
