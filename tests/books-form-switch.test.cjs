/* tests/books-form-switch.test.cjs - the one switch of the books pages' new form: missing key, unknown part and broken text are all OFF.
 * HAND: saved "head, plchart,nonsense" on: head and plchart, nothing else; no key: nothing.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-form.js'), 'utf8');
/** load the module over a fake page that holds `saved` under cb_books_form (undefined: no key; an Error: the store is blocked) */
function load(saved) {
  const classes = [];
  const window = {
    document: { documentElement: { classList: { add: (name) => classes.push(name) } } },
    cbStoreRead: (key, fallback) => (key !== 'cb_books_form' || saved === undefined || saved instanceof Error ? fallback : saved),
  };
  vm.runInNewContext(source, { window });
  return { bookForm: window.bookForm, classes };
}
const PARTS = ['head', 'plchart', 'ledgerwin', 'bas', 'letters', 'bs', 'daybook', 'ledgerpick', 'findings'];
const on = (saved) => { const page = load(saved); return PARTS.filter((part) => page.bookForm(part)); };

assert.deepStrictEqual(on(undefined), [], 'missing key: off');
assert.deepStrictEqual(load(undefined).classes, [], 'missing key: no class on the page');
assert.deepStrictEqual(on(new Error('private mode')), [], 'a blocked store: off');
for (const broken of ['', '1', 'true', '{"head":true}', '["head"]', 'HEAD', 'headbas', 'head;bas']) assert.deepStrictEqual(on(broken), [], 'broken text is off: ' + broken);
assert.deepStrictEqual(on('head, plchart,nonsense'), ['head', 'plchart']);
assert.strictEqual(load('nonsense').bookForm('nonsense'), false, 'an unknown part is never on');
assert.deepStrictEqual(load('head,bas').classes, ['bf-head', 'bf-bas']);
/* no reader on the page: off, never a throw */
const bare = {};
vm.runInNewContext(source, { window: bare });
assert.strictEqual(bare.bookForm('head'), false);
/* the books pages a firm's seat opens load it after the reader it uses */
for (const file of ['accounts.html', 'network.html']) {
  const page = fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
  assert.ok(page.indexOf('/app/books-form.js') > page.indexOf('/app/device-id.js') && page.indexOf('/app/device-id.js') >= 0, file + ' loads the switch');
}
console.log('books-form-switch: ok');

/* BAS-HEAD (daylink-1225): no switch function at all (app, crm, finance, tasks pages) or the part off = today's page; on = the title and the one chip, and never a word about lodging */
{
  const vm = require('vm'), assert = require('assert'), fs = require('fs'), path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period-close.js'), 'utf8');
  const draw = (switchOn, answer) => {
    const sandbox = { txf: (words, vars) => words.replace(/\{(\w+)\}/g, (_, key) => vars[key]), esc: String, bkDate: String, peReturnStage: (r) => ({ lodge: !r.said }), answer };
    if (switchOn !== undefined) sandbox.bookForm = () => switchOn;
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    return vm.runInContext("[peBasTitle(answer, 'BAS'), peBasDueChipHTML(answer)]", sandbox);
  };
  const open = { form: 'BAS', total_payable_minor: 0, period: { due: '2026-10-28', overdue: true } };
  for (const off of [undefined, false]) assert.deepStrictEqual(Array.from(draw(off, open)), ['BAS', '']);
  const [title, chip] = draw(true, open);
  assert.strictEqual(title, 'BAS (prepared here)');
  assert.ok(/class="pe-due over"/.test(chip) && /Due 2026-10-28, not closed here/.test(chip) && !/lodg/i.test(title + chip));
  assert.ok(/, closed here</.test(draw(true, { form: 'BAS', total_payable_minor: 100000, period: { due: '2026-10-28', closed: true } })[1]));
  assert.strictEqual(draw(true, { form: 'BAS', total_payable_minor: 233000, said: true, period: { due: '2026-10-28' } })[1], '');
  assert.deepStrictEqual(Array.from(draw(true, { form: 'VAT201', period: open.period })), ['BAS', '']);
  assert.deepStrictEqual(Array.from(draw(true, { form: 'GST101', period_choices: [1], period: open.period })), ['BAS', '']);
  assert.deepStrictEqual(Array.from(draw(true, { form: 'F5', short: 'GST return', period: open.period })), ['BAS', '']);
  console.log('PASS BAS head: off = today, on = title + chip');
}

/* ── "What stands out" (cap-books-findings.js, part findings): off = nothing added; a check not looked at is never "nothing stands out" ── */
{
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-findings.js'), 'utf8');
  const sandbox = { module: { exports: {} }, esc: (text) => String(text), tx: (text) => text, txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), BK: {} };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  const F = sandbox.module.exports, money = (minor) => 'A$' + (minor / 100).toFixed(2);
  const main = { insertBefore: () => assert.fail('off: the page must not be touched') };
  for (const off of [undefined, () => false]) { sandbox.bookForm = off; F.ovFindingsPaint(main); }
  const none = { looked: true, rows: [] }, unread = { looked: false, rows: [] };
  assert.ok(/Nothing stands out in the four checks: possible duplicate payment, much higher than usual for that payee, supplier bills with no tax invoice, overdue supplier bills\./.test(F.ovFindBoxHtml(none, none, money)));
  const noBank = F.ovFindBoxHtml(none, unread, money);
  assert.ok(/Bank statement lines: not looked at here/.test(noBank) && !/Nothing stands out/.test(noBank));
  const noDues = F.ovFindBoxHtml(unread, none, money);
  assert.ok(/Supplier bills: not looked at here/.test(noDues) && !/Nothing stands out/.test(noDues));
  const found = F.ovFindBoxHtml({ looked: true, rows: [{ kind: 'overdue', count: 1, total: 110000 }] }, { looked: true, rows: [{ kind: 'dup', count: 2, payees: [['PUMPHOUSE CARD', 2]] }] }, money);
  assert.ok(/1 bill · <b[^>]*>A\$1100\.00<\/b>/.test(found) && /2 lines/.test(found) && /data-find="bank\|PUMPHOUSE CARD"/.test(found) && !/Nothing stands out/.test(found));
  sandbox.bkNeedsSum = () => ({ no_tax_invoice: 1, overdue: 1, overdue_minor: 110000 });
  assert.strictEqual(F.ovFindSupplier().looked, false, 'no Dues answer: not looked at');
  sandbox.BK.duesRaw = { needs: {} };
  assert.deepStrictEqual(Array.from(F.ovFindSupplier().rows, (row) => [row.kind, row.count, row.total].join(' ')), ['no_tax_invoice 1 ', 'overdue 1 110000']);
  assert.strictEqual(F.ovFindBank().looked, false, 'no statement lines loaded: not looked at');
  console.log('PASS what stands out: off = untouched, not looked at is said, counts and the one total');
}
