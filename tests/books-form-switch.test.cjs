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
