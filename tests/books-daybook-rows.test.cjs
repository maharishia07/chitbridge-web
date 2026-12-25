/* tests/books-daybook-rows.test.cjs - the Day book's one row an entry, behind the books switch.
 * HAND: (1) 17 Dec PUMPHOUSE 72.14: Dr Motor vehicle expenses, Cr Business bank account. (2) 61.60 = 56.00 expense + 5.60 GST paid: debit "Motor vehicle expenses and 1 more".
 * (3) the reversal of (1): Dr Business bank account, Cr Motor vehicle expenses. Off (no switch, a phone, another view): the Day book as it was.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const kind = {};
vm.runInNewContext(read('day-book-kind.js'), kind); /* the real rule for which account names a side */

/** the module over a fake page: the switch, the view, the screen width */
function load({ part = true, view = 'A', phone = false } = {}) {
  const window = {
    bookForm: part === null ? undefined : (name) => part && name === 'daybook',
    localStorage: { getItem: () => view },
    CBList: { isPhone: () => phone, reform: (key, form) => { window.forms[key] = form; } },
    forms: {},
    bkDec: () => 2,
    CBLocale: { number: (value) => value.toFixed(2) },
    CBUiMoney: { minorToMajor: (minor) => minor / 100 },
    BK: { dv: { r: { total: 154, currency: 'AUD' } } },
    dayBookSideLines: kind.dayBookSideLines,
    dayBookTotal: (entry) => entry.total_minor,
    bkDvGroupEntries: () => 27,
    tx: (word) => word,
    txf: (word, values) => word.replace('{n}', values.n),
    txn: (one, many, count) => (count === 1 ? one : many).replace('{count}', count),
    esc: (text) => String(text),
  };
  vm.runInNewContext(read('cap-daybook-view.js'), { window });
  return Object.assign(window.CBDayRows, { form: window.forms.daybook });
}
const motor = { code: '6300', name: 'Motor vehicle expenses' }, bank = { code: '1500', name: 'Business bank account' }, gst = { code: '2210', name: 'GST paid' };
const fuel = { entry_no: 'MJ/1', what: 'PUMPHOUSE CARD PURCHASE', total_minor: 7214, lines: [{ ...motor, dr_minor: 7214 }, { ...bank, cr_minor: 7214 }] };
const withGst = { entry_no: 'MJ/2', total_minor: 6160, lines: [{ ...gst, dr_minor: 560 }, { ...motor, dr_minor: 5600 }, { ...bank, cr_minor: 6160 }] };
const reversal = { entry_no: 'MJ/3', total_minor: 7214, event_type: 'reversal', lines: [{ ...bank, dr_minor: 7214 }, { ...motor, cr_minor: 7214 }] };

const declared = {
  key: 'daybook', gist: () => 'g', gistHtml: () => 'g', gistTid: () => 'g',
  group: { default: 'day', fig: () => 'day figure', by: () => ['d', 'd'] },
  columns: ['date', 'desc', 'debit', 'credit', 'no', 'kind', 'mark', 'evidence', 'flag', 'amount'].map((key) => ({ key, cell: () => key })),
};
const list = load().options(declared, 'AUD');
const cell = (key, entry) => list.columns.find((column) => column.key === key).cell(entry).replace(/<[^>]*>/g, '');

assert.deepStrictEqual(Array.from(list.defaultCols), ['date', 'desc', 'dracc', 'cracc', 'amount', 'evidence'], 'the drawing: one evidence column');
assert.deepStrictEqual(Array.from(list.columns.slice(6).map((column) => column.key)), ['no', 'kind'], 'the chooser keeps the rest');
assert.strictEqual(cell('evidence', fuel), 'evidencemarkflag', 'nothing the page had is dropped: the three chips stand together');
assert.deepStrictEqual([cell('dracc', fuel), cell('cracc', fuel), cell('amount', fuel)], ['Motor vehicle expenses', 'Business bank account', '72.14']);
assert.deepStrictEqual([cell('dracc', withGst), cell('cracc', withGst), cell('amount', withGst)], ['Motor vehicle expenses and 1 more', 'Business bank account', '61.60'], 'the main account, never the tax line first');
assert.deepStrictEqual([cell('dracc', reversal), cell('cracc', reversal), cell('amount', reversal)], ['Business bank account', 'Motor vehicle expenses', '72.14']);
assert.strictEqual(list.group.default, 'month');
assert.strictEqual(list.group.fig([], 'month', '2026-12'), '27 entries');
assert.strictEqual(list.group.fig([], 'day', '2026-12-17'), 'day figure', 'day and week keep their own figures');
assert.strictEqual(list.total, 154, '100 shown of 154');
assert.ok(!list.gist && !list.gistHtml, 'one row: no second line');
assert.strictEqual(declared.key, 'daybook', 'the declared list is not changed');

assert.strictEqual(load().form(declared).key, 'daybook-rows', 'the list mounted is the one-row one');
assert.strictEqual(load({ part: false }).form(declared), declared, 'off: the declared list, the same object');
assert.strictEqual(load().on(), true);
assert.strictEqual(load({ part: false }).on(), false, 'switch off');
assert.strictEqual(load({ part: null }).on(), false, 'a page without the switch reader');
assert.strictEqual(load({ view: 'B' }).on(), false, 'the other views stay');
assert.strictEqual(load({ phone: true }).on(), false, 'a phone stays');
assert.ok(/o = formed\(o\)/.test(read('list-ctl.js')), 'every mount asks for the page\'s form');
assert.ok(read('accounts-start.js').includes('/app/cap-daybook-view.js'), 'the page loads it');
console.log('books-daybook-rows: ok');
