'use strict';
/* A report pressed in the Compare box opens its page with the box closed, and that page's row holds each choice once; a column of one month is said as that month.
   Run: node tests/compare-report-press-1229.test.cjs */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const handlers = {};
const opened = [];
const context = {
  console,
  tx: (words) => words, esc: (words) => String(words), txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => String(values[name])),
  bkToday: () => '2026-11-30', monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  bookForm: () => true, bkTab: (tab) => opened.push(tab), CBBankOver: { open: () => opened.push('bank') },
  CBTopRow: { pickButton: () => '<button></button>', dropHtml: () => '<div></div>', html: () => '' },
  document: { addEventListener: (type, handler) => { (handlers[type] = handlers[type] || []).push(handler); }, getElementById: () => null },
};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-compare.js'), 'utf8'), context);
const compare = context.CBCompare;

for (const [report, tab] of [['bank', 'bank'], ['bas', 'gstclose']]) {
  compare.choose('pl', 'by', 'month');
  handlers.click.forEach((press) => press({ target: { closest: (selector) => (selector === '.cmp-pop' ? {} : null) } })); /* the press is inside the box */
  compare.choose('pl', 'report', report);
  assert.strictEqual(opened[opened.length - 1], tab, report + ': its page opens');
  assert.strictEqual(compare.byMenu('pl').open, false, report + ': the box is closed');
  compare.seen(report, [{ from: '2026-09-01', to: '2026-09-30' }, { from: '2026-10-01', to: '2026-10-31' }]);
  const row = compare.menus(report);
  const labels = row.map((one) => one.label);
  for (const label of ['Report', 'Compare', 'How many', 'Ending', 'Show', 'Change', 'Order']) assert.strictEqual(labels.filter((one) => one === label).length, 1, report + ': ' + label + ' stands once, got ' + labels.join(', '));
  assert.ok(row.filter((one) => one.panel).every((one) => one.key === 'find'), report + ': no second box of the same choices');
}
assert.strictEqual(compare.heading({ from: '2026-09-01', to: '2026-09-30' }), 'Sep 2026', 'one month, one name');
console.log('compare-report-press-1229: ok');
