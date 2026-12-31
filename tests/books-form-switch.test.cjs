/* tests/books-form-switch.test.cjs - the one switch of the books pages' new form: no key = the default; empty, "none", unknown part and broken text are all OFF.
 * HAND: saved "head, plchart,nonsense" on: head and plchart, nothing else; blocked store: the default.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-form.js'), 'utf8');
/* the one safe read itself, taken from its file: never a copy of it */
const cbStoreRead = vm.runInNewContext('(' + /function cbStoreRead[\s\S]*?\r?\n  \}/.exec(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'device-id.js'), 'utf8'))[0] + ')', { root: {} });
/** load the module over a fake page that holds `saved` under cb_books_form (undefined: no key; an Error: the store is blocked) */
function load(saved) {
  const classes = [];
  const window = {
    document: { documentElement: { classList: { add: (name) => classes.push(name) } } },
    cbStoreRead,
    localStorage: { getItem: (key) => { if (saved instanceof Error) throw saved; return key === 'cb_books_form' && saved !== undefined ? saved : null; } },
  };
  vm.runInNewContext(source, { window });
  return { bookForm: window.bookForm, classes };
}
/* every word the switch knows, and those of them a device that never chose does not get ("shortmenu" is on for everybody since 29 Dec) */
const PARTS = ['head', 'plchart', 'ledgerwin', 'ledgergroup', 'bas', 'letters', 'bs', 'daybook', 'ledgerpick', 'findings', 'bankwin', 'dueslist', 'paylist', 'duesrow', 'plmonths', 'todolist', 'doing', 'newentry',
  'periodend', 'daybookrow', 'risk-credit', 'risk-cash', 'risk-operations', 'risk-market', 'risk-compliance', 'shortmenu', 'tbrow', 'ledgerrow', 'addbank', 'renew', 'risk-calendar', 'firmbank', 'compare', 'bankflow'];
const NOT_BY_DEFAULT = ['risk-operations', 'risk-market'];
const on = (saved) => { const page = load(saved); return PARTS.filter((part) => page.bookForm(part)); };

assert.deepStrictEqual(on(undefined), PARTS.filter((part) => NOT_BY_DEFAULT.indexOf(part) < 0), 'missing key: the default, one version for everybody');
assert.deepStrictEqual(on(new Error('private mode')), on(undefined), 'a blocked store: the default, as for no key');
assert.deepStrictEqual(on(''), [], 'an empty key: all off');
assert.deepStrictEqual(on('none'), [], '"none": all off');
assert.deepStrictEqual(on('findings'), ['findings'], 'one part: exactly it');
/* the class on <html> says what bookForm says, for each of them */
for (const saved of [undefined, '', 'none', 'findings', 'nonsense', new Error('private mode'), 'head,plchart']) assert.deepStrictEqual(load(saved).classes, on(saved).map((part) => 'bf-' + part), 'classes: ' + String(saved));
for (const broken of ['1', 'true', '{"head":true}', '["head"]', 'HEAD', 'headbas', 'head;bas']) assert.deepStrictEqual(on(broken), [], 'broken text is off: ' + broken);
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

/* ── "What stands out" (cap-books-findings.js, part findings): off = nothing added; a check not looked at is never "nothing stands out" ── */
{
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-findings.js'), 'utf8');
  const sandbox = { module: { exports: {} }, esc: (text) => String(text), tx: (text) => text, txf: (text, values) => text.replace('{count}', values.count), txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), BK: {} };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  const F = sandbox.module.exports, money = (minor) => 'A$' + (minor / 100).toFixed(2);
  const main = { insertBefore: () => assert.fail('off: the page must not be touched') };
  for (const off of [undefined, () => false]) { sandbox.bookForm = off; F.ovFindingsPaint(main); }
  const none = { looked: true, rows: [] }, unread = { looked: false, rows: [] };
  assert.strictEqual(F.ovFindBoxHtml(none, none, money), '<p class="hint" data-testid="ov-find-none">Nothing stands out</p>');
  const noBank = F.ovFindBoxHtml(none, unread, money);
  assert.ok(/Bank statement lines: not looked at here/.test(noBank) && !/Nothing stands out/.test(noBank));
  const noDues = F.ovFindBoxHtml(unread, none, money);
  assert.ok(/Supplier bills: not looked at here/.test(noDues) && !/Nothing stands out/.test(noDues));
  const found = F.ovFindBoxHtml({ looked: true, rows: [{ kind: 'overdue', count: 1, total: 110000 }] }, { looked: true, rows: [{ kind: 'dup', count: 2, kept: true, payees: [['PUMPHOUSE CARD', 2]] }] }, money);
  assert.ok(/· PUMPHOUSE CARD<\/small>/.test(found) && />Show the payments</.test(found) && />Show the bills</.test(found));
  const two = F.ovFindBoxHtml(none, { looked: true, rows: [{ kind: 'high', count: 2, kept: true, payees: [['A', 1], ['B', 1]] }] }, money);
  assert.ok(/· 2 payees/.test(two) && /data-find="bank\|"/.test(two), 'several payees: the press opens the list, not one of them');
  assert.ok(/1 bill · <b[^>]*>A\$1100\.00<\/b>/.test(found) && /2 lines/.test(found) && /data-find="bank\|PUMPHOUSE CARD"/.test(found) && !/Nothing stands out/.test(found));
  const readOnly = F.ovFindBoxHtml(none, { looked: true, rows: [{ kind: 'dup', count: 2, kept: false, payees: [['A', 2]] }] }, money);
  assert.ok(/was not kept/.test(readOnly) && !/data-find="bank/.test(readOnly), 'a statement only read here: no press that would land on an empty tab');
  sandbox.bkNeedsSum = () => ({ no_tax_invoice: 1, overdue: 1, overdue_minor: 110000 });
  assert.strictEqual(F.ovFindSupplier().looked, false, 'no Dues answer: not looked at');
  sandbox.BK.duesRaw = { needs: {} };
  assert.strictEqual(F.ovFindSupplier().looked, false, 'the read just asked for failed: the old answer is not a look');
  sandbox.BK.duesAt = Date.now();
  assert.deepStrictEqual(Array.from(F.ovFindSupplier().rows, (row) => [row.kind, row.count, row.total].join(' ')), ['no_tax_invoice 1 ', 'overdue 1 110000']);
  assert.strictEqual(F.ovFindBank().looked, false, 'no statement lines loaded: not looked at');
  /* the box and the payments window count held lines through one reader (the window's bgwFlags over the real rules): the lines in the box's rows are the lines the window holds back */
  const rules = require(path.join(__dirname, '..', 'public', 'app', 'bank-groups.js'));
  const windowSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-group-window.js'), 'utf8');
  const pick = (name) => new RegExp('^(?:function ' + name + '\\b[\\s\\S]*?^}|const ' + name + ' = .*)$', 'm').exec(windowSource)[0];
  const line = (key, day, minor) => ({ key, ref: key, line: { debit_minor: minor, date: day, narration: 'PUMPHOUSE CARD' } });
  const lines = [line('a', '2026-08-11', 6160), line('b', '2026-08-11', 6160), line('c', '2026-10-05', 41800), line('d', '2026-07-02', 6540), line('e', '2026-07-09', 5402), line('f', '2026-07-16', 7299), line('g', '2026-07-23', 5141)];
  Object.assign(sandbox, { bgpFlags: rules.bgpFlags, bgpWordsOf: (item) => item.line.narration, bgcAllLines: (l) => l, bgcDayOf: (item) => item.line.date, bgbItem: (key) => lines.find((l) => l.key === key),
    bghPrimed: () => true, bkshStatementAccount: () => ({ code: '1500' }), bghLater: () => new Set(), bghGroups: () => ({ needs: [{ items: lines }] }), bulkEligible: () => true });
  vm.runInContext(["BGW_HOLDS", "bgwWhole", "bgwFlags", "bgwHas"].map(pick).join('\n').replace(/^const /gm, 'var '), sandbox);
  const rows = F.ovFindBank().rows, whole = sandbox.bgwWhole({ items: lines }), flags = sandbox.bgwFlags({ items: lines });
  const held = whole.filter((item) => sandbox.bgwHas(flags, item.key, sandbox.BGW_HOLDS)).length;
  assert.deepStrictEqual(Array.from(rows, (row) => [row.kind, row.count].join(' ')), ['dup 2', 'high 1']);
  assert.strictEqual(rows[0].count + rows[1].count, held, 'box rows and window held lines are equal');
  /* a seat whose menu has no such page: Dues stands in for Payables, and with neither the lines stay plain, no press that leads nowhere */
  const bill = () => F.ovFindBoxHtml({ looked: true, rows: [{ kind: 'overdue', count: 1, total: 110000 }] }, { looked: false, rows: [] }, money);
  sandbox.bookForm = () => true;
  sandbox.MENU_VIEWS = [['daybook'], ['dues'], ['overview']];
  assert.ok(/data-find="dues\|overdue"/.test(bill()), 'the adviser: the press stands, the list is Dues');
  assert.strictEqual(F.ovFindBillsPage(), 'dues');
  sandbox.MENU_VIEWS = [['daybook'], ['overview']];
  assert.ok(/Late supplier bills/.test(bill()) && !/<button/.test(bill()), 'neither list: words only');
  const unseen = F.ovFindBoxHtml({ looked: false, rows: [] }, { looked: false, rows: [] }, money);
  assert.ok(/Supplier bills: not looked at here</.test(unseen), 'a seat that may not look is told so, not that a read failed');
  delete sandbox.MENU_VIEWS;
  assert.strictEqual(F.ovFindBillsPage(), 'payables');

  /* LW25-16 · 17: the profit picture and the tax tile, only with the part on */
  const kit = { CBDraw: { seriesKit: {} } }; /* the real colour rule, from the chart's own file */
  require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'chart-draw-inside.js'), 'utf8'), kit);
  sandbox.CBDraw = kit.CBDraw;
  sandbox.bkMoney = (minor) => (minor < 0 ? '-' : '') + 'A$' + (Math.abs(minor) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }); /* the form the shared money helper gives: the minus first, with commas */
  const months = [{ key: '2026-11', value: -130000 }, { key: '2026-12', value: 5000, hatch: true }];
  sandbox.bookForm = () => false;
  assert.strictEqual(F.ovFindProfit(months, 'AUD', 360), null);
  assert.strictEqual(F.ovFindTaxLabel('Refund due', { period_label: 'FY27 Q2' }), 'Refund due');
  sandbox.bookForm = (part) => part === 'findings';
  const looks = F.ovFindProfit(months, 'AUD', 360);
  assert.deepStrictEqual([looks.valueLabels, looks.fmt(-130000), looks.noteOf('2026-11'), looks.noteOf('2026-12')], ['inside', '-A$1,300.00', 'Loss', 'Profit so far']);
  assert.ok(/red/.test(looks.colourOf('2026-11')) && /green/.test(looks.colourOf('2026-12')), 'a loss is never green');
  assert.strictEqual(F.ovFindTaxLabel('Refund due', { period_label: 'FY27 Q2' }), 'Refund due · FY27 Q2');
  assert.strictEqual(F.ovFindTaxLabel('Refund due', {}), 'Refund due');
  console.log('PASS what stands out: off = untouched, not looked at is said, counts and the one total');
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
