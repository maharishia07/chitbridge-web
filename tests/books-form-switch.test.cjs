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

/* BAS-HEAD: no switch function at all (app, crm, finance, tasks pages) or the part off = today's page; on = the shared sentence beside the title and the one mark in the card */
{
  const vm = require('vm'), assert = require('assert'), fs = require('fs'), path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period-close.js'), 'utf8');
  const draw = (switchOn, answer) => {
    const sandbox = { txf: (words, vars) => words.replace(/\{(\w+)\}/g, (_, key) => vars[key]), tx: (words) => words, esc: String, bkDate: String, peReturnStage: (r) => ({ word: r.said ? 'Lodged, as you said' : 'Prepared, not lodged', lodge: !r.said }), answer,
      document: { createElement: () => ({}) } };
    if (switchOn !== undefined) sandbox.bookForm = () => switchOn;
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    return vm.runInContext("(() => { const node = { textContent: '', beside: [], append: (...said) => node.beside.push(...said) }; peBasTitlePaint(node, answer, 'BAS'); return [node.textContent, node.beside.map((n) => n.textContent).join(' | '), peBasDueChipHTML(answer)]; })()", sandbox);
  };
  const open = { form: 'BAS', total_payable_minor: 0, authority: 'ATO', portal: 'ATO Online services for business', period: { due: '2026-10-28', overdue: true } };
  for (const off of [undefined, false]) assert.deepStrictEqual(Array.from(draw(off, open)), ['BAS', '', '']);
  const [title, beside, chip] = draw(true, open);
  assert.strictEqual(title, 'BAS');
  assert.strictEqual(beside, 'Prepared here, lodged in the ATO portal (ATO Online services for business) | Prepared here, lodged in the ATO portal');
  assert.ok(/class="pe-due over"/.test(chip) && /Due 2026-10-28, not closed here/.test(chip));
  assert.ok(/, closed here</.test(draw(true, { form: 'BAS', total_payable_minor: 100000, period: { due: '2026-10-28', closed: true } })[2]));
  assert.ok(/>Lodged, as you said</.test(draw(true, { form: 'BAS', total_payable_minor: 233000, said: true, period: { due: '2026-10-28' } })[2]));
  for (const form of [{ form: 'VAT201' }, { form: 'GST101', period_choices: [1] }, { form: 'F5', short: 'GST return' }]) assert.deepStrictEqual(Array.from(draw(true, Object.assign({ period: open.period }, form))), ['BAS', '', '']);
  console.log('PASS BAS head: off = today, on = the sentence beside the title + one mark');
}

/* ACC-558 (LW25-21): the exported file holds the page's own labels and amounts, the return's own amount with its parts, says whose it is and "prepared here, not lodged from here", carries no id, and is offered only with the switch on */
{
  const vm = require('vm'), assert = require('assert'), fs = require('fs'), path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period-close.js'), 'utf8');
  const words = (text, vars) => text.replace(/\{(\w+)\}/g, (_, key) => vars[key]);
  const sandbox = { tx: (text) => text, txf: words, esc: String, bkDate: String, peTaxWord: () => 'GST', bkPlainMinor: (minor) => (minor / 100).toFixed(2), bkCsvCell: (v) => (String(v).includes(',') ? '"' + v + '"' : String(v)), peSel: (id) => '<' + id + '>', peReturnStage: (r) => ({ lodge: !r.said, word: 'So far' }), window: {}, on: false };
  sandbox.bookForm = () => sandbox.on;
  /* whose books, from the real helper (books-acting.js): the export itself reads no session */
  const seat = { SESSION: { role: 'entity', name: 'Corner Cafe' }, tx: (text) => text };
  seat.window = seat;
  vm.createContext(seat);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-acting.js'), 'utf8'), seat);
  sandbox.window.CBBooksActing = seat.CBBooksActing;
  seat.SESSION = { role: 'staff', name: 'Sam', entity: 'Corner Cafe Pty' };
  assert.strictEqual(seat.CBBooksActing.booksName(), 'Corner Cafe Pty');
  seat.SESSION = { role: 'staff', name: 'Sam' };
  assert.strictEqual(seat.CBBooksActing.booksName(), ''); /* a staff name is never the shop's */
  seat.SESSION = { role: 'entity', name: 'Corner Cafe' };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  const run = (code) => vm.runInContext(code, sandbox);
  /* HAND: the cafe's Jul-Sep owes GST 830.00 + PAYG 1,500.00 = 2,330.00; closed and 1,000.00 paid, the file still says 2,330.00 */
  const answer = { form: 'BAS', currency: 'AUD', net_minor: 83000, payable_minor: 83000, payg_payable_minor: 150000, total_payable_minor: 233000, closed_state: { closed: true, paid_minor: 100000, still_total_minor: 133000 }, period: { period: '2026-Q1', label: 'Q1', due: '2026-10-28', chit_id: 'secret-1' }, boxes: [{ code: '1B', label: 'GST on purchases', amount_minor: 43345, accounts: [{ code: '2210', account_id: 'secret-2' }] }] };
  sandbox.answer = answer;
  assert.strictEqual(run('peBasExportButtonsHTML(answer)'), '');
  sandbox.on = true;
  assert.strictEqual(run('peBasExportButtonsHTML(answer)'), '<pr_export>');
  sandbox.PE_RET = { r: answer };
  assert.deepStrictEqual([run("peBasPickBare({ period: '2026-Q1' })"), run("peBasPickBare({ period: '2026-Q2' })")], [true, false]);
  assert.strictEqual(run('peBasCsv(peBasFile(answer))'), 'return,BAS\r\nbusiness,Corner Cafe\r\nstatus,"prepared here, not lodged from here"\r\nfigures,"Due 2026-10-28, closed here"\r\nperiod,Q1\r\ndue,2026-10-28\r\ncurrency,AUD\r\ncode,label,amount,tax\r\n1B,GST on purchases,433.45,\r\n,To pay,2330.00,\r\n,GST,830.00,\r\n,PAYG withheld,1500.00,\r\n');
  assert.ok(!/secret|2210/.test(run('JSON.stringify(peBasFile(answer))')));
  /* HAND: PAYG 1,000.00 to pay with a GST refund of 100.00: both are in the file */
  sandbox.answer = { ...answer, net_minor: -10000, payable_minor: 0, payg_payable_minor: 100000, total_payable_minor: 100000, closed_state: null };
  assert.ok(/,PAYG withheld,1000\.00,\r\n,GST refund due,100\.00,\r\n$/.test(run('peBasCsv(peBasFile(answer))')));
  sandbox.answer = { ...answer, said: true };
  assert.strictEqual(run('peBasExportButtonsHTML(answer)'), '');
  console.log('PASS BAS export: the page figures, the return\'s own amount and parts, whose it is, no id, only with the switch');
}
