'use strict';
// @type: unit
/**
 * books-ledger-window.test.cjs - the ledger's window (LW25-32/36, 25 Dec): its two sides, what the boxes keep, and the box's button with the switch on and off.
 * OWNS      the proof, by hand figures, that a cash or bank ledger reads Money out / Money in, every other Debit / Credit, that the side with more entries opens, and that the button is the window's only with bookForm('ledgerwin')
 * CALLED BY ci.yml (the unit checks)
 * ALSO      could not read is said in words; every word on screen goes through the string layer (locale T(), here tx); no colour of its own, so cream and dark (theme, AA contrast) follow the page's tokens
 * NOT HERE  the walk of the window at 1366 and 390 is on a booked box and is recorded in the PR
 * CARD      14-accounting/books
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.tx = (words) => words;
const win = require('../public/app/books-ledger-window.js');
require('../public/app/top-row.js');
require('../public/app/sort-heads.js');
require('../public/app/books-ledger-window-period.js'); /* the window's own parts, held so that open() does not wait for a script tag */
require('../public/app/books-ledger-window-rows.js');
global.bkFyFrom = () => '2026-07-01';
global.bkToday = () => '2026-12-25';
global.monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
/* HAND FIGURES: a bank ledger with 60,000.00 in once and three out: 44.00, 55.00, 418.00 */
const reply = { currency: 'AUD', lines: [{ date: '2026-07-01', dr_minor: 6000000, cr_minor: 0 }, { date: '2026-08-18', dr_minor: 0, cr_minor: 4400 }, { date: '2026-09-02', dr_minor: 0, cr_minor: 5500 }, { date: '2026-10-05', dr_minor: 0, cr_minor: 41800 }] };
const bank = win.sidesOf('1500'), other = win.sidesOf('6080');
assert.deepStrictEqual(bank.map((side) => side.words), ['Money out', 'Money in']);
assert.deepStrictEqual(other.map((side) => side.words), ['Debit', 'Credit']);
assert.strictEqual(win.openSide(reply, bank).words, 'Money out');
assert.strictEqual(win.openSide(reply, other).words, 'Credit', 'read as a ledger of the other kind it opens on the side with more entries');
ok('the sides are named by the ledger\'s kind and the fuller one opens');
win.set({ currency: 'AUD' });
const out = win.linesOf(reply, bank[0]), amounts = (lines) => lines.map((entry) => entry.minor).join();
assert.strictEqual(amounts(out), '4400,5500,41800');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '55', under: '', sort: 'date' }, {})), '5500,41800', 'At least keeps the amount itself');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '', under: '55', sort: 'date' }, {})), '4400', 'Under keeps less than it');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '', under: '', sort: 'amount' }, {})), '41800,5500,4400');
assert.strictEqual(amounts(win.shownLines(out, { only: 'twins', over: '', under: '', sort: 'date' }, { 1: true })), '4400', 'only the marked twins');
ok('At least, Under, Largest first and the twins keep what they say');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '', under: '', sort: 'newest' }, {})), '41800,5500,4400', 'newest first: October, September, August');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '', under: '', sort: 'smallest' }, {})), '4400,5500,41800');
ok('Newest first and Smallest first order the same lines');
/* what is chosen shows as a chip each, with its own ×; HAND: 55.00 is 5500, 418.00 is 41800 */
const narrow = require('../public/app/books-ledger-window-narrow.js');
global.txf = (words, values) => words.replace(/\{(\w+)\}/g, (_, name) => values[name]);
const chips = narrow.chips({ state: { only: 'twins', over: '55', under: '418', days: null }, currency: 'AUD', amount: (minor) => String(minor) });
assert.deepStrictEqual(chips.map((chip) => [chip.key, chip.words]), [['over', 'At least 5500'], ['under', 'Under 41800'], ['only', 'Same day, same amount']]);
ok('a chip for each thing chosen, none for what is not');
/* a holiday list still being read is drawn again when the read ends; one that ends without the shop's state says so instead of reading for ever */
global.bgcShop = () => ({ state: 'loading', days: {} });
global.bgcStateAnswer = () => Promise.resolve();
let redrawn = 0;
narrow.awaitShop([], () => redrawn++);
setTimeout(() => {
  assert.strictEqual(redrawn, 1);
  assert.strictEqual(narrow.shopOf([]).state, 'failed');
  delete global.bgcShop;
  delete global.bgcStateAnswer;
  ok('a list that could not be read is said, not left reading');
}, 0);
/* the ledger box's button: the window only with the switch on */
const owned = (on) => {
  const names = [];
  const page = { bookForm: (part) => on && part === 'ledgerwin', BK: {}, document: { createElement: () => ({}), head: { appendChild: () => {} } }, CB_BUILD: '1', CBFocusPop: { mark: () => {}, item: () => {}, takeOver: (selector, name) => names.push(selector + ' ' + name) } };
  page.window = page;
  vm.runInNewContext(fs.readFileSync(app('cap-books-focus.js'), 'utf8'), page);
  return names;
};
assert.deepStrictEqual(owned(true), ['#lt_pane Open this ledger large']);
assert.deepStrictEqual(owned(false), []);
ok('the box button opens the ledger window only with the switch on');
/* no colour of its own: every colour is a theme token */
const source = fs.readFileSync(app('books-ledger-window.js'), 'utf8');
assert.strictEqual(/#[0-9a-fA-F]{3,6}\b|rgb\(/.test(source), false);
ok('the window names no colour of its own, so both themes follow the page');
/* a read that fails is said in words, and a read that works is drawn with every word through tx */
const opened = async (read) => {
  const node = { innerHTML: '', open: false, showModal: () => {}, setAttribute: () => {}, addEventListener: () => {}, querySelector: () => ({ scrollTop: 0, querySelector: () => null }), contains: () => false, remove: () => {} };
  let made = false;
  global.document = { activeElement: null, getElementById: (id) => (id === 'lw_sheet' && made ? node : null), createElement: () => node, head: { appendChild: () => {} }, body: { appendChild: () => { made = true; } } };
  global.addEventListener = () => {};
  Object.assign(global, {
    CBMonthFollow: { tie: () => ({}), monthAtTop: () => '' }, /* the calendar tie has its own cases (tests/month-follow.test.cjs) */
    bkDrillReadAll: read, bkErr: () => 'Could not read the ledger', tx: (words) => '«' + words + '»', txf: (words) => '«' + words + '»', txn: (one) => one, esc: (text) => text,
    bkMoney: (minor) => String(minor), bkDate: (day) => day, bkDrCr: (minor) => Math.abs(minor) + (minor < 0 ? ' Cr' : ' Dr'), bgpFlags: () => ({}), CBUiMoney: { input: () => '<input>' }, CBDraw: { control: () => '', calendar: () => '' }
  });
  await global.CBLedgerWindow.open('1500', '2026-07-01', '2026-12-25', null);
  const html = node.innerHTML;
  global.CBLedgerWindow.close();
  return html;
};
(async () => {
  assert.ok((await opened(() => Promise.reject(new Error('down')))).includes('Could not read the ledger'));
  ok('a ledger that could not be read is said in words');
  const html = await opened(() => Promise.resolve(Object.assign({ account: { name: 'Bank' }, closing_minor: 1 }, reply)));
  ['«Money out» · 3', '«Money in» · 1', '«At least»', '«Under»', '«Balance»', '«When»'].forEach((words) => assert.ok(html.includes(words), words));
  assert.strictEqual(win.linesOf(reply, bank[0]).length, 3);
  ok('the window opens on money out, both counts shown, words through the string layer');
  /* Athi 27 Dec, the drawing ledger-window-top2.html: title, Filters and Close on ONE row, the sides and When inside Filters, the list ordered by its own headings, no Sort button; how many and how much at the foot */
  const at = (id) => html.indexOf('data-testid="' + id + '"');
  assert.ok(at('ledger-window-title') < at('ledger-window-filters') && at('ledger-window-filters') < at('ledger-window-close') && !html.includes('class="grow"'), 'one row');
  assert.ok(at('ledger-window-title') < at('ledger-window-side') && at('ledger-window-side') < at('ledger-window-filters') && at('ledger-window-filters') < at('ledger-window-chart') && at('ledger-window-sort') < 0, 'the sides stand on the top line, out of Filters, Sort is gone');
  assert.strictEqual(html.split('data-value="dr"').length + html.split('data-value="cr"').length, 4, 'each side is offered once');
  assert.ok(at('ledger-window-month-before') > 0 && at('ledger-window-month-after') < at('ledger-window-filters'), 'the month arrows stand on the top line too');
  ['ledger-window-when-year', 'ledger-window-when-2026-07', 'ledger-window-from', 'ledger-window-to', 'ledger-window-twins', 'ledger-window-col-date', 'ledger-window-col-name', 'ledger-window-col-amount'].forEach((id) => assert.ok(at(id) > 0, id));
  assert.ok(html.includes('▲') && !html.includes('data-cbtr-remove'), 'oldest first marked, no chip with nothing chosen');
  assert.ok(at('ledger-window-count') > at('ledger-window-list') && html.split('ledger-window-count').length === 2, 'the count is at the foot, said once');
  ok('one row on top, the headings order the list, the count at the foot');
  /* a wider read that fails keeps what is on screen and says so */
  const kept = { innerHTML: '', open: false, showModal: () => {}, setAttribute: () => {}, addEventListener: () => {}, querySelector: () => ({ scrollTop: 0, querySelector: () => null }), contains: () => false, remove: () => {} };
  global.document.getElementById = () => kept;
  global.bkDrillReadAll = () => Promise.resolve(Object.assign({ account: { name: 'Bank' } }, reply));
  await global.CBLedgerWindow.open('1500', '2026-09-01', '2026-09-30', null);
  global.bkDrillReadAll = () => Promise.reject(new Error('down'));
  global.CBLedgerWindow.press({ what: 'when', value: 'year' });
  await new Promise((done) => setTimeout(done, 0));
  assert.ok(kept.innerHTML.includes('ledger-window-readfail') && kept.innerHTML.includes('ledger-window-row'), 'the old days stay, with the sentence');
  global.CBLedgerWindow.close();
  ok('a wider read that fails keeps the old view and says so');
  /* grouped: the heading names the group and each group draws one line (the four group functions once went missing in a move, and no case grouped) */
  global.document.getElementById = () => kept;
  global.document.querySelector = () => null;
  global.bkDrillReadAll = () => Promise.resolve(Object.assign({ account: { name: 'Bank' } }, reply));
  global.bookForm = () => true;
  await global.CBLedgerWindow.open('1500', '2026-07-01', '2026-12-25', null);
  global.CBLedgerWindow.press({ what: 'group', value: 'month' });
  assert.ok(kept.innerHTML.includes('ledger-window-group"') && kept.innerHTML.includes('Sep 2026'), 'a month group is titled in three letters');
  ok('grouped by month the window draws its groups');
  global.CBLedgerWindow.press({ what: 'group', value: '' });
  global.CBLedgerWindow.close();
  delete global.bookForm;
  /* a wider read cut short keeps the old days */
  await global.CBLedgerWindow.open('1500', '2026-09-01', '2026-09-30', null);
  global.bkDrillReadAll = () => Promise.resolve(Object.assign({ account: { name: 'Bank' } }, reply, { next: 'more', lines: [] }));
  global.CBLedgerWindow.press({ what: 'when', value: 'year' });
  await new Promise((done) => setTimeout(done, 0));
  assert.ok(kept.innerHTML.includes('ledger-window-readfail') && kept.innerHTML.includes('ledger-window-row'), 'a cut read does not replace what is held');
  ok('a wider read cut short keeps the old view and says so');
  /* two picks close together: the older read ending last is dropped */
  let late = null;
  global.bkDrillReadAll = () => new Promise((done) => { late = done; });
  global.CBLedgerWindow.press({ what: 'when', value: 'year' });
  global.CBLedgerWindow.press({ what: 'when', value: '2026-09' });
  late(Object.assign({ account: { name: 'Bank' } }, reply, { lines: [] }));
  await new Promise((done) => setTimeout(done, 0));
  assert.ok(kept.innerHTML.includes('Sep 2026') && !kept.innerHTML.includes('No entries to show'), 'the last pick wins');
  ok('an older read that ends later is dropped');
  global.CBLedgerWindow.close();
  /* HAND, the bank ledger in December: brought forward 51,917.24, nothing in, 828.81 out, balance 51,088.43; opening + debit - credit = closing */
  const december = { currency: 'AUD', account: { name: 'Bank' }, opening_minor: 5191724, closing_minor: 5108843, lines: [{ date: '2026-12-02', dr_minor: 0, cr_minor: 82881, entry_id: 'e1' }] };
  const month = await opened(() => Promise.resolve(Object.assign({}, december)));
  ['«Brought forward» <b>5191724 Dr</b>', '«Money in» <b>0</b>', '«Money out» <b>82881</b>', '«Balance»', '<b>5108843 Dr</b>'].forEach((words) => assert.ok(month.includes(words), words));
  assert.ok(month.indexOf('ledger-window-opening') < month.indexOf('ledger-window-total-dr'), 'brought forward stands before the two sides');
  assert.strictEqual(5191724 + 0 - 82881, 5108843);
  ok('the foot carries what was brought forward, and it adds up to the balance');
  /* a ledger on the credit side: 100.00 Cr brought forward, 30.00 paid off, 50.00 more owed: 120.00 Cr */
  const owed = await opened(() => Promise.resolve({ currency: 'AUD', account: { name: 'Owed' }, opening_minor: -10000, closing_minor: -12000, lines: [{ date: '2026-12-02', dr_minor: 3000, cr_minor: 0 }, { date: '2026-12-03', dr_minor: 0, cr_minor: 5000 }] }));
  ['<b>10000 Cr</b>', '<b>3000</b>', '<b>5000</b>', '<b>12000 Cr</b>'].forEach((words) => assert.ok(owed.includes(words), words));
  assert.strictEqual(-10000 + 3000 - 5000, -12000);
  ok('the same on the credit side');
  /* a cut read: the sides' totals are the read's own sums, not the lines held */
  const cut = await opened(() => Promise.resolve(Object.assign({ next: 'more', totals: { dr_minor: 900000, cr_minor: 700000 } }, december)));
  assert.ok(cut.includes('<b>900000</b>') && cut.includes('<b>700000</b>'));
  ok('a cut read shows the sums the read carries');
  /* REP-86, opened from a statement line. HAND: a Profit and loss expense, opening 200.00 Dr, closing 500.00 Dr: the period's movement is 300.00; a line that said 310.00 differs by 10.00 */
  const drill = fs.readFileSync(app('cap-books-drill.js'), 'utf8').match(/function bkDrillFigure[\s\S]*?\n\}/)[0];
  global.bkDrillFigure = vm.runInNewContext('(' + drill + ')', { window: { CBMoney: global.CBMoney }, Number });
  const rent = { currency: 'AUD', account: { name: 'Rent' }, opening_minor: 20000, closing_minor: 50000, lines: [{ date: '2026-12-02', dr_minor: 30000, cr_minor: 0 }] };
  const from = async (line) => {
    const node = { innerHTML: '', open: false, showModal: () => {}, setAttribute: () => {}, addEventListener: () => {}, querySelector: () => ({ scrollTop: 0, querySelector: () => null }), contains: () => false, remove: () => {} };
    global.document.getElementById = () => node;
    global.bkDrillReadAll = () => Promise.resolve(Object.assign({}, rent));
    await global.CBLedgerWindow.open('6110', '2026-12-01', '2026-12-31', null, line);
    const drawn = node.innerHTML;
    global.CBLedgerWindow.close();
    return drawn;
  };
  const agreed = await from({ tab: 'pl', minor: 30000 }), apart = await from({ tab: 'pl', minor: 31000 }), balance = await from({ tab: 'bs', minor: 50000 });
  assert.ok(agreed.includes('ledger-window-movement') && agreed.includes('<b>30000 Dr</b>') && !agreed.includes('ledger-window-differs'));
  assert.ok(apart.includes('ledger-window-differs'), 'a line that said something else is told so');
  assert.ok(!balance.includes('ledger-window-differs') && !balance.includes('ledger-window-movement'), 'a balance sheet line is held against the closing balance');
  ok('opened from a line, the entries are held against the line\'s own figure');
  /* REP-86, the press itself: with the window on, a line opens it on its own period; off, or on a netted line, the list under the line as before */
  const calls = [], press = (on, members) => {
    const page = { bookForm: () => on, window: null, bkDrillMembers: () => members, CBLedgerWindow: { open: (...given) => calls.push(given) }, Number };
    page.window = page;
    const large = fs.readFileSync(app('cap-books-drill.js'), 'utf8').match(/function bkDrillLarge[\s\S]*?\n\}/)[0];
    return vm.runInNewContext('(' + large + ')', page)({ getAttribute: () => '30000' }, '6110', '2026-12-01', '2026-12-31', 'pl');
  };
  assert.strictEqual(press(true, [{ code: '6110' }]), true);
  assert.deepStrictEqual([calls[0][0], calls[0][1], calls[0][2], calls[0][4].tab, calls[0][4].minor], ['6110', '2026-12-01', '2026-12-31', 'pl', 30000]);
  assert.strictEqual(press(false, [{ code: '6110' }]), false);
  assert.strictEqual(press(true, [{ code: '2200' }, { code: '2210' }]), false);
  assert.strictEqual(calls.length, 1);
  ok('a statement line opens the large window at once, with the switch on and one ledger');
  /* a line chosen in the list lights its day: its cell alone, brought into view through the calendar tie; a chit's line shuts the window instead */
  const cell = (day) => { const set = { 'data-cbcal-day': day, 'aria-selected': 'false' }; return { getAttribute: (name) => set[name], setAttribute: (name, value) => { set[name] = value; } }; };
  const row = (day) => ({ dataset: { day: day, chit: '' }, classList: { toggle: (_, on) => { row.lit[day] = on; } } });
  row.lit = {};
  const cells = [cell('2026-11-30'), cell('2026-12-02'), cell('2026-12-03')], rows = [row('2026-12-02'), row('2026-12-03'), row('2026-11-30')], shown = [];
  const lit = () => cells.filter((one) => one.getAttribute('aria-selected') === 'true').map((one) => one.getAttribute('data-cbcal-day'));
  const sheet = { innerHTML: '', open: false, showModal: () => {}, setAttribute: () => {}, addEventListener: () => {}, querySelector: () => ({ scrollTop: 0, querySelector: () => null }), contains: () => false, remove: () => {},
    querySelectorAll: (selector) => (selector === '.lw-row' ? rows : cells) };
  global.document.getElementById = () => sheet;
  global.CBMonthFollow = { tie: () => ({ show: (item, month) => shown.push(item.getAttribute('data-cbcal-day') + ' ' + month) }), monthAtTop: () => '' };
  global.bkDrillReadAll = () => Promise.resolve(Object.assign({ account: { name: 'Bank' } }, december));
  global.bkTPress = () => {};
  await global.CBLedgerWindow.open('1500', '2026-07-01', '2026-12-25', null);
  global.CBLedgerWindow.line(rows[0]);
  assert.deepStrictEqual(lit(), ['2026-12-02']);
  global.CBLedgerWindow.line(rows[1]);
  assert.deepStrictEqual(lit(), ['2026-12-03'], 'the first goes out');
  assert.deepStrictEqual([row.lit['2026-12-02'], row.lit['2026-12-03']], [false, true]);
  global.CBLedgerWindow.line(rows[2]);
  assert.deepStrictEqual(shown, ['2026-12-02 2026-12', '2026-12-03 2026-12', '2026-11-30 2026-11'], 'a day of another month is handed to the calendar to show');
  global.CBLedgerWindow.close();
  ok('a chosen line lights its day, the one before goes out');
  /* a pressed line is the T-account's press; a chit shuts the window first */
  const pressed = [];
  global.bkTPress = (row) => pressed.push(row.dataset.chit);
  global.CBLedgerWindow.line({ dataset: { chit: '' } });
  global.CBLedgerWindow.line({ dataset: { chit: 'c1' } });
  assert.deepStrictEqual(pressed, ['', 'c1']);
  assert.ok(month.includes('data-key="e1"'));
  ok('a pressed line opens what it opens in the T-account');
  /* Escape goes through the shared way out: an opened entry closes first, then the window; nothing while another dialog lies over it */
  const exits = [], shut = [];
  global.CBSheetKeys = { exit: (host, spec) => exits.push(spec) };
  delete require.cache[require.resolve('../public/app/books-ledger-window.js')];
  require('../public/app/books-ledger-window.js');
  await opened(() => Promise.resolve(Object.assign({}, december)));
  assert.strictEqual(exits.length, 2);
  let entries = [{ previousElementSibling: 'row' }], dialogs = 1;
  global.document.querySelectorAll = (selector) => (selector === 'dialog[open]' ? { length: dialogs } : entries);
  global.document.getElementById = () => ({ remove: () => {} });
  global.bkTClose = (row) => shut.push(row);
  const top = exits.filter((spec) => spec.open()).pop();
  top.close();
  assert.deepStrictEqual(shut, ['row'], 'the opened entry first');
  entries = [];
  assert.strictEqual(exits.filter((spec) => spec.open()).length, 1, 'then the window');
  dialogs = 2;
  assert.strictEqual(exits.filter((spec) => spec.open()).length, 0, 'a question over the window keeps its own Escape');
  ok('Escape closes the opened entry, then the window, through CBSheetKeys');
  /* the window gives the keyboard back to the button that opened it, hidden or not at that moment */
  const given = [], opener = { isConnected: true, style: { display: 'none' }, focus: () => given.push(opener.style.display) };
  global.bkDrillReadAll = () => new Promise(() => {});
  global.document.getElementById = () => ({ innerHTML: '', open: true, remove: () => {} }); /* a window already on the page */
  global.CBLedgerWindow.open('1500', '2026-07-01', '2026-12-25', opener);
  global.CBLedgerWindow.close();
  assert.deepStrictEqual(given, ['block']);
  ok('focus goes back to the control, shown first');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
