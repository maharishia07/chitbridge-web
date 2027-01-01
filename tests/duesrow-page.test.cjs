/* tests/duesrow-page.test.cjs - the one-line Dues page's rows (public/app/duesrow-rows.js): the four figures are the server's, the number under each is the lines the list then holds, the foot equals what
 * stands above, and the switch word leaves every page as it was while it is off.
 * OWNS      the proof of app/duesrow-rows.js and of the word's row in app/books-places.js
 * FLOW      the real files in a stand-in page (vm), made-up figures in whole cents
 * CARD      16-finance/collections
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', name), 'utf8');

const unit = { CBUiMoney: { sumMinor: (values) => values.reduce((all, value) => all + Number(value), 0) } };
vm.runInNewContext(read('app/duesrow-rows.js'), unit);
const rows = unit.CBDuesRowRows;
/* what the stand-in page returns is of its own realm: compared as plain data */
const same = (got, expected, words) => assert.deepStrictEqual(JSON.parse(JSON.stringify(got)), expected, words);

const party = (id, name, ages, extra) => Object.assign({ party_id: id, party_no: 'P-' + id, name, age_minor: Object.assign({ not_due: 0, d0_30: 0, d31_60: 0, over60: 0 }, ages), needs: {}, bill_nos: ['B-' + id] }, extra || {});
const parties = [
  party('1', 'Made-up Ferries', { d0_30: 3000, over60: 245000000 }, { days_late: 147, oldest_due: '2026-08-02' }),
  party('2', 'Made-up Sailmakers', { not_due: 4000000 }, { oldest_due: '2027-01-03', needs: { bills: 1, query: 1 } }),
  party('3', 'Made-up Boatyard', { d31_60: 104536 }, { days_late: 52 }),
  party('4', 'Made-up Paid Ahead', {}),
  { party_id: '9', name: 'Made-up Supplier Only' }
];
const customers = rows.customers(parties, 'AUD');
same(customers.map((row) => row.id), ['1', '2', '3'], 'a customer with nothing on a bill, and a supplier only, are not lines');
const totals = { not_due: { minor: 4000000 }, d0_30: { minor: 3000 }, d31_60: { minor: 104536 }, over60: { minor: 245000000 } };
const tiles = rows.tiles('rcv', customers, totals, 'AUD');
same(tiles.map((tile) => tile.count), [1, 1, 1, 1]);
const ask = { side: 'rcv', tile: '', filter: '', words: '', sort: 'owed' };
const all = rows.shown(customers, ask, 'AUD');
assert.strictEqual(all[0].id, '1', 'the most owed first');
assert.strictEqual(rows.totalOf(all, tiles, ask, 'AUD'), 249107536, 'the foot is the four figures together, to the cent');
for (const tile of tiles) {
  const narrowed = Object.assign({}, ask, { tile: tile.key }), cut = rows.shown(customers, narrowed, 'AUD');
  assert.strictEqual(cut.length, tile.count, 'the number under ' + tile.key + ' is the lines the list then holds');
  assert.strictEqual(rows.totalOf(cut, tiles, narrowed, 'AUD'), tile.minor, 'the foot under ' + tile.key + ' is that figure');
  assert.strictEqual(cut.reduce((sum, row) => sum + row.owed, 0), tile.minor, 'and the lines add up to it');
}
same(rows.shown(customers, Object.assign({}, ask, { filter: 'query' }), 'AUD').map((row) => row.id), ['2']);
same(rows.shown(customers, Object.assign({}, ask, { words: 'b-3' }), 'AUD').map((row) => row.id), ['3'], 'a bill number finds its customer');

/* days under a figure are the days of that box's bill: the server's one count is used only in the oldest box holding money, else it is still to be read */
const under = (tile, list) => rows.shown(list || customers, Object.assign({}, ask, { tile }), 'AUD').filter((row) => row.id === '1')[0];
assert.strictEqual(under('over60').days, 147);
assert.strictEqual(under('d0_30').days, null, 'a server without days per age: a younger box does not borrow the older bill\'s days');
assert.strictEqual(under('d0_30').due, null);
const perAge = rows.customers([Object.assign({}, parties[0], { age_days: { d0_30: 12, d31_60: null, over60: 147 } })], 'AUD');
assert.strictEqual(under('d0_30', perAge).days, 12);
assert.strictEqual(under('over60', perAge).days, 147);

const bill = (ref, partyId, due, amount, after, tile) => ({ kind: 'bill', ref, party_id: partyId, name: 'Made-up Mill ' + partyId, bill_no: ref, due_date: due, amount_minor: amount, after_minor: after, tile });
const payList = { cheques_counted: true, rows: [bill('a', 's1', '2026-12-20', 100, 450, 'late'), bill('b', 's2', '2027-01-02', 300, 150, 'week'), bill('c', 's1', '2027-01-20', 700, -550, 'month')] };
const suppliers = rows.suppliers(payList, {}, 'AUD');
same(suppliers.map((row) => [row.id, row.owed, row.due, row.after]), [['s1', 800, '2026-12-20', -550], ['s2', 300, '2027-01-02', 150]]);
const late = rows.shown(suppliers, { side: 'pay', tile: 'late', sort: 'due' }, 'AUD', payList);
same(late.map((row) => [row.id, row.owed, row.after]), [['s1', 100, 450]], 'a pressed figure keeps only its bills');
assert.strictEqual(rows.suppliers(Object.assign({}, payList, { cheques_counted: false }), {}, 'AUD')[0].after, null, 'without the cheques taken off, what is left is not said');
assert.deepStrictEqual(JSON.parse(JSON.stringify(rows.days(payList, '2027-01', 'AUD'))), { '2027-01-02': { minor: 300, count: 1 }, '2027-01-20': { minor: 700, count: 1 } });
assert.strictEqual(rows.aheads({ side_net: { customer: { paid_ahead_minor: 50000 } } }, 'rcv', []).minor, 50000);
assert.strictEqual(rows.aheads({ side_net: { customer: { paid_ahead_minor: 0 } } }, 'rcv', []), null);
assert.strictEqual(rows.asCsv(all.slice(0, 1), 'rcv', ['Customer', 'Owed', 'Days late', 'Due'], (value) => String(value), (minor) => (minor / 100).toFixed(2)), 'Customer,Owed,Days late,Due\r\nMade-up Ferries,2450030.00,147,2026-08-02');

/* a customer who owes is always a line, also without the split by age; and lines that are not the figures above are known to differ */
const unsplit = rows.customers([
  { party_id: '5', name: 'Made-up Chandler', side: 'customer', balance_minor: 8325000 },
  party('6', 'Made-up Rigger', {}, { balance_minor: 700 }),
  { party_id: '7', name: 'Made-up Prepaid', side: 'customer', balance_minor: -500 }
], 'AUD');
same(unsplit.map((row) => [row.id, row.owed, row.unaged]), [['5', 8325000, true], ['6', 700, true]], 'the amount is the server\'s; one paid ahead stays out');
assert.strictEqual(rows.shown(unsplit, Object.assign({}, ask, { tile: 'not_due' }), 'AUD').length, 0, 'without a split a line stands under no age');
assert.strictEqual(rows.apart(customers, tiles, 'AUD'), false);
assert.strictEqual(rows.apart(unsplit, tiles, 'AUD'), true);
assert.strictEqual(rows.apart([], tiles, 'AUD'), true, 'money above and no line under it');
assert.strictEqual(rows.apart([], rows.tiles('rcv', [], {}, 'AUD'), 'AUD'), false, 'nothing above, nothing below');

/* the switch word: off, the places are as they were; on, one page stands on the three views and the two twins leave the menu */
const places = (words) => {
  const ctx = { window: {}, BK: { views: { dues: 'old dues', receivables: 'old receivables', payables: 'old payables' } }, bookForm: (word) => words.includes(word), document: { createElement: () => ({}), head: { appendChild: () => {} } }, Promise };
  ctx.window.cbDuesTwin = () => 'the old rule';
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('app/books-places.js'), ctx);
  return { ctx, hides: (id) => vm.runInContext('placeHides', ctx)(id) };
};
const off = places([]), on = places(['duesrow']);
assert.deepStrictEqual(Object.values(off.ctx.BK.views), ['old dues', 'old receivables', 'old payables'], 'off: the views are the old ones');
assert.strictEqual(off.hides('receivables') || off.hides('payables'), false, 'off: the menu keeps both');
assert.strictEqual(off.ctx.window.cbDuesTwin(), 'the old rule');
assert.ok(Object.values(on.ctx.BK.views).every((view) => typeof view === 'function'), 'on: all three views paint the new page');
assert.ok(on.hides('receivables') && on.hides('payables') && !on.hides('dues'), 'on: Receivables and Payables leave the menu, Dues stays');
/* the rule has one definition (app/cap-books-needs.js), which reads the word: a book with one side only folds with the word off, never with it on */
const twinRule = read('app/cap-books-needs.js').match(/window\.cbDuesTwin = function[\s\S]*?\r?\n};/)[0];
const twin = (on1) => { const ctx = { window: {}, BK: { duesRaw: {} }, bkDuesRows: (side) => (side === 'rcv' ? [1] : []), placeOn: (word) => on1 && word === 'duesrow' }; vm.createContext(ctx); vm.runInContext(twinRule, ctx); return ctx.window.cbDuesTwin('receivables'); };
assert.strictEqual(twin(false), true, 'off: a one-sided book folds Dues into that side');
assert.strictEqual(twin(true), false, 'on: Dues is never folded into one side');
/* under the supplier list: what "Left after it" leaves out is said with the money it starts from, and nowhere that column does not stand */
const pageCode = read('app/place-duesrow.js');
const footRule = pageCode.match(/function leftOutWords\(list\)[^\n]*/)[0] + '\n' + pageCode.match(/function footHTML\(\) {[\s\S]*?\r?\n {2}}/)[0];
const foot = (view, side, list) => {
  const ctx = { state: { view, data: { currency: 'AUD', payList: list } }, onSuppliers: () => side === 'pay', tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => values[name]), bkMoney: (minor) => 'M' + minor, esc: (words) => words, aheadHTML: () => '', CBPlaces: { leftAfterWords: () => 'Left after it: cheques written and the bills above taken off; money coming in, tax and pay not counted.' } /* app/books-places.js holds the words */ };
  vm.createContext(ctx);
  vm.runInContext(footRule, ctx);
  return ctx.footHTML();
};
const owing = { money_minor: 500, cheques_counted: true, rows: [], held: [] };
const leftOut = 'money coming in, tax and pay not counted.';
assert.ok(foot('list', 'pay', owing).includes('Money today M500. Left after it: cheques written and the bills above taken off; ' + leftOut), 'suppliers, the list: said');
assert.ok(!foot('calendar', 'pay', owing).includes(leftOut) && !foot('pattern', 'pay', owing).includes(leftOut), 'no such column: not said');
assert.ok(!foot('list', 'rcv', owing).includes(leftOut), 'customers: not said');
assert.ok(!foot('list', 'pay', Object.assign({}, owing, { money_minor: null })).includes(leftOut) && !foot('list', 'pay', Object.assign({}, owing, { cheques_counted: false })).includes(leftOut), 'no money figure, or cheques not counted: not said');
/* W2-102: two reads side by side started each other again for ever (33 reads in 10 s). The page's own answer is not news; another reader's answer brings one more read */
const pick = (pattern, words) => { const found = pageCode.match(pattern); assert.ok(found, words); return found[0]; };
const readRule = [
  pick(/var storingOwn = false;[\s\S]*?\r?\n {2}}/, 'the page marks its own answer'),
  pick(/function onScreen\(mine\)[^\n]*/, 'a page that was left reads nothing'),
  pick(/function readAgain\(mine\) {[\s\S]*?\r?\n {2}}/, 'one way to ask for one more read'),
  pick(/function watchBooks\(\) {[\s\S]*?\r?\n {2}}/, 'the page hears newer answers'),
  pick(/async function refresh\(mine\) {[\s\S]*?\r?\n {2}}/, 'the read again')
].join('\n');
assert.ok(/storeOwn\(reply\)/.test(pick(/async function read\(\) {[\s\S]*?\r?\n {2}}/, 'the read')), 'the read stores its answer as its own');
const settle = () => new Promise((done) => setTimeout(done, 400));
(async () => {
  const ctx = { setTimeout, asked: 0, tx: (words) => words, bkFailedRead: () => {}, fitHeight: () => {}, paintList: () => {}, root: { bkDuesStore: (answer) => answer, addEventListener: () => {} } };
  ctx.fresh = () => ({ data: { reply: {} }, bills: {}, body: { isConnected: true, querySelector: () => true } });
  ctx.read = async () => { ctx.asked += 1; await new Promise((done) => setTimeout(done, 15)); const reply = {}; ctx.storeOwn(reply); return { reply }; };
  vm.createContext(ctx);
  vm.runInContext('var state = fresh();\n' + readRule + '\nwatchBooks();', ctx);
  ctx.root.bkDuesStore({});
  await settle();
  assert.strictEqual(ctx.asked, 1, 'another reader brought a newer answer: read once, then quiet');
  ctx.asked = 0;
  ctx.root.bkDuesStore({});
  await new Promise((done) => setTimeout(done, 5));
  ctx.root.bkDuesStore({});
  ctx.root.bkDuesStore({});
  await settle();
  assert.strictEqual(ctx.asked, 2, 'newer answers while it reads: exactly one more read, then quiet');
  ctx.asked = 0;
  ctx.root.bkDuesStore({});
  vm.runInContext('state = fresh();', ctx); /* the page is drawn anew before the read starts */
  ctx.root.bkDuesStore({});
  await settle();
  assert.strictEqual(ctx.asked, 1, 'a page drawn anew is read once, the one before it not at all');
  ctx.asked = 0;
  vm.runInContext('state.body.isConnected = false;', ctx);
  ctx.root.bkDuesStore({});
  await settle();
  assert.strictEqual(ctx.asked, 0, 'the page was left: nothing is read any more');
  console.log('duesrow-page: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
