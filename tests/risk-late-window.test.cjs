'use strict';
/**
 * risk-late-window.test.cjs - the late-customers window of Risk & Compliance, its files loaded as the browser loads them, with the host's helpers stood in for:
 * List | Calendar, the server's day totals, a picked day, one window at a time, the line that says whose it is, the Download and the column word "Amount".
 * Run: node tests/risk-late-window.test.cjs
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '../public/app');
const fill = (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => (name in values ? values[name] : all));
let passed = 0, failed = 0;
const waits = [];
function ok(name, run) {
  waits.push(async () => {
    try { await run(); passed++; console.log('  ok   ' + name); } catch (err) { failed++; console.log('  FAIL ' + name + ' - ' + err.message); }
  });
}

/* a fresh page: one world of globals, the window's own files run in it */
function page(answer) {
  const world = {
    tx: (words) => words, txf: fill, txn: (one, many, count) => fill(count === 1 ? one : many, { count: count, n: count }), esc: (words) => String(words),
    bkMoney: (minor, currency) => currency + ' ' + minor, bkDate: (day) => day, shopDay: (day) => 'on ' + day, console: console,
    bkSortBy: (valueOf, numeric) => (a, b) => (numeric ? valueOf(a) - valueOf(b) : String(valueOf(a)).localeCompare(String(valueOf(b)))),
    bkCsvCell: (value) => String(value), bkMinorText: (minor) => String(minor), saved: [], grids: [], asked: 0,
    bkSaveCsv: (name, text) => world.saved.push(text), document: { addEventListener: () => {} }, bookForm: () => true,
    CBDraw: { calendar: (bills, options) => { world.grids.push({ bills: bills, options: options }); return '<grid>'; } },
    api: () => { world.asked++; return Promise.resolve(answer); }
  };
  world.window = world;
  vm.createContext(world);
  for (const file of ['risk-words.js', 'cap-books-risk.js', 'risk-open.js', 'risk-calendar.js']) vm.runInContext(fs.readFileSync(path.join(APP, file), 'utf8'), world, { filename: file });
  return world;
}

/* two late customers; Ash 10100 late on 12 Nov, Birch 5000 late on 1 Oct and 700 late on 16 Dec */
const rows = [{ party_id: 'ash', name: 'Ash', days_late: 44, needs: { overdue_minor: 10100 }, age_minor: 10100 }, { party_id: 'birch', name: 'Birch', days_late: 86, needs: { overdue_minor: 5700 }, age_minor: 5000 }];
const bill = (party, due, minor, age) => ({ party_id: party, due: due, amount_minor: minor, late: true, age: age });
const answer = {
  calendar: {
    bills: [bill('birch', '2026-10-01', 5000, 'over_60'), bill('ash', '2026-11-12', 10100, '31_60'), bill('birch', '2026-12-16', 700, 'up_to_30')],
    sums: { late: { '2026-10-01': 5000, '2026-10': 5000, '2026-11-12': 10100, '2026-11': 10100, '2026-12-16': 700, '2026-12': 700 }, over_60: { '2026-10-01': 5000, '2026-10': 5000 }, '31_60': {}, up_to_30: {} }
  }
};

/* the window as rkPop leaves it, with a dialog that keeps what is painted into it */
function open(world, band) {
  const slot = { innerHTML: '' }, shownRows = [];
  const popup = { band: band, q: '', rows: rows.slice(), total: 2, sort: { key: 'late', dir: -1 }, head: [], dialog: { open: true, querySelector: () => slot, remove: () => {} }, list: { refresh: (list) => shownRows.push(list.map((row) => row.name)) } };
  vm.runInContext('RISK', world).popup = popup;
  vm.runInContext('RISK', world).answer = { currency: 'AUD', as_of: '2026-12-26' };
  return { popup: popup, slot: slot, shownRows: shownRows };
}
const writers = (world) => ({ tx: world.tx, txf: world.txf, esc: world.esc, money: (minor) => 'AUD ' + minor, date: (day) => day });
const settle = () => new Promise((resolve) => setImmediate(resolve));

ok('the window opens on List: no grid is drawn and no bill is read', () => {
  const world = page(answer), held = open(world, 'any');
  world.CBRiskCalendar.inWindow(held.popup, writers(world));
  assert.ok(/data-rk-as="list" aria-pressed="true"/.test(held.slot.innerHTML) && /data-rk-as="calendar" aria-pressed="false"/.test(held.slot.innerHTML), held.slot.innerHTML);
  assert.deepStrictEqual([world.asked, world.grids.length], [0, 0]);
});
ok('Calendar draws the late bills with the server\'s day and month totals; nothing is added in the page', async () => {
  const world = page(answer), held = open(world, 'any');
  world.CBRiskCalendar.inWindow(held.popup, writers(world));
  world.CBRiskCalendar.choose(held.popup, 'calendar');
  await settle();
  const grid = world.grids[world.grids.length - 1], sum = grid.options.sum;
  assert.strictEqual(grid.bills.length, 3);
  assert.strictEqual(sum(grid.bills.filter((one) => one.due === '2026-11-12')), 10100);
  assert.strictEqual(sum([]), 0);
  assert.strictEqual(grid.options.value(grid.bills[0]), grid.bills[0]);
});
ok('a window of one age holds only the bills of that age', async () => {
  const world = page(answer), held = open(world, 'over_60');
  held.popup.rows = [rows[1]];
  world.CBRiskCalendar.inWindow(held.popup, writers(world));
  world.CBRiskCalendar.choose(held.popup, 'calendar');
  await settle();
  assert.deepStrictEqual(Array.from(world.grids[world.grids.length - 1].bills, (one) => one.amount_minor), [5000]);
});
ok('a picked day narrows the list to its customers, the same day again puts them back; List shows everybody', async () => {
  const world = page(answer), held = open(world, 'any');
  world.CBRiskCalendar.inWindow(held.popup, writers(world));
  world.CBRiskCalendar.choose(held.popup, 'calendar');
  await settle();
  world.grids[world.grids.length - 1].options.onPick('2026-11-12');
  assert.deepStrictEqual(Array.from(held.shownRows[held.shownRows.length - 1]), ['Ash']);
  world.grids[world.grids.length - 1].options.onPick('');
  assert.strictEqual(held.shownRows[held.shownRows.length - 1].length, 2);
  world.grids[world.grids.length - 1].options.onPick('2026-10-01');
  world.CBRiskCalendar.choose(held.popup, 'list');
  assert.strictEqual(held.shownRows[held.shownRows.length - 1].length, 2);
});
ok('with a search on, the calendar asks to clear it and shows no total', async () => {
  const world = page(answer), held = open(world, 'any');
  held.popup.q = 'ash';
  world.CBRiskCalendar.inWindow(held.popup, writers(world));
  world.CBRiskCalendar.choose(held.popup, 'calendar');
  await settle();
  assert.ok(held.slot.innerHTML.includes('Clear the search to see the calendar') && world.grids.length === 0, held.slot.innerHTML);
});
ok('a server with no day totals yet: the calendar says it is not ready', async () => {
  const world = page({ calendar: { bills: answer.calendar.bills } }), held = open(world, 'any');
  world.CBRiskCalendar.inWindow(held.popup, writers(world));
  world.CBRiskCalendar.choose(held.popup, 'calendar');
  await settle();
  assert.ok(held.slot.innerHTML.includes('The calendar is not ready yet') && world.grids.length === 0, held.slot.innerHTML);
});
ok('one window at a time: a second press while it stands opens nothing; one stepped aside for a bill is put away', () => {
  const world = page(answer), held = open(world, 'any');
  assert.strictEqual(world.rkAlreadyOpen(), true);
  let removed = 0;
  held.popup.away = true;
  held.popup.dialog.remove = () => removed++;
  assert.deepStrictEqual([world.rkAlreadyOpen(), removed], [false, 1]);
  held.popup.dialog.open = false;
  assert.strictEqual(world.rkAlreadyOpen(), false);
});
ok('the column beside Days late is "Amount": in every window, its orders and its Download', () => {
  const world = page(answer);
  const labels = (band) => Array.from(world.rkCols(band), (col) => col.label);
  assert.deepStrictEqual(labels('any'), ['Customer', 'Oldest bill due', 'Days late', 'Amount']);
  assert.deepStrictEqual(labels('31_60'), ['Customer', 'Oldest bill due', 'Days late', 'Amount', 'Late in all']);
  assert.deepStrictEqual(Array.from(world.rkSorts(), (order) => order.label)[0], 'Amount');
  const held = open(world, '31_60');
  held.popup.head = ['Shop · late on 26 Dec 2026 · AUD', '31–60 days', '2 customers'];
  world.rkCsv(held.popup, rows);
  const lines = world.saved[0].split('\r\n');
  assert.strictEqual(lines[0], 'Shop · late on 26 Dec 2026 · AUD');
  assert.strictEqual(lines[3], 'Customer,Days late,Amount,Late in all');
});

(async () => {
  for (const run of waits) await run();
  console.log('risk-late-window: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed ? 1 : 0;
})();
