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
assert.deepStrictEqual([cell('dracc', withGst), cell('cracc', withGst), cell('amount', withGst)], ['Motor vehicle expenses and 1 more: GST paid', 'Business bank account', '61.60'], 'the main account, never the tax line first');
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
assert.ok(/o = FORMS\[o\.key\] \? FORMS\[o\.key\]\(o\) : o;/.test(read('list-ctl.js')), 'every mount asks for the page\'s form');
assert.strictEqual(list.formOf, 'daybook', 'CBList.get by the list\'s own name still finds it');

/* two accounts counted, not three lines: two lines on the main account are still one account */
const split = { entry_no: 'MJ/9', lines: [{ ...motor, dr_minor: 3000, cr_minor: 0 }, { ...motor, dr_minor: 2600, cr_minor: 0 }, { ...bank, dr_minor: 0, cr_minor: 5600 }] };
assert.strictEqual(load().side(split, 'dr_minor').more, 0, 'no "and 1 more" for a second line on the same account');

/* a filter reads the rest first, so the count against the whole has looked at the whole: 100 held of 221, 5 match among the held and 2 among the rest */
const listCtl = read('list-ctl.js');
const slice = (from, to) => listCtl.slice(listCtl.indexOf(from), listCtl.indexOf(to, listCtl.indexOf(from)));
const paged = async (filtered, readAllFirst) => {
  const all = Array.from({ length: 221 }, (_, at) => ({ hit: at < 5 || at === 150 || at === 200 }));
  let held = all.slice(0, 100), drawn = null;
  const list = { o: { readAllFirst, loadAll: { incomplete: () => held.length < all.length, run: async () => { held = all; } } }, s: {} };
  const paint = () => { drawn = held.filter((row) => !filtered || row.hit).length; return true; };
  const steps = ['CblPart', 'Step2', 'Step3', 'Step4', 'Step5', 'Step6', 'Step7', 'Step8', 'Step9', 'CblSentinel'].map((name, at) => (at ? 'const paintList' + (name === 'CblSentinel' ? 'CblSentinel' : name) + ' = () => true;' : 'const paintListCblPart = paint;')).join('');
  const paintList = new Function('paint', 'isNarrowed', 'needsOn', 'remote', 'safe', '$', 'T', steps + slice('  function loadAllThen(', '  function setQ(') + slice('  function paintList(I) {', '  function footHTML(') + 'return paintList;')(
    paint, () => filtered, () => false, () => false, (fn, other) => { try { return fn(); } catch (failure) { return other; } }, () => null, (_, words) => words);
  paintList(list);
  await new Promise((resolve) => setImmediate(resolve));
  return drawn;
};
(async () => {
  assert.strictEqual(await paged(true, true), 7, '7 shown of 221, not the 5 among the held');
  assert.strictEqual(await paged(false, true), 100, 'nothing narrowed: no extra read');
  assert.strictEqual(await paged(true, false), 5, 'off: as today');
  console.log('books-daybook-rows: all of the range is read before a filter: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
assert.ok(read('accounts-start.js').includes('/app/cap-daybook-view.js'), 'the page loads it');

/* who entered it, and the bank's own words first (verify's union walk, 25 Dec: the adviser's own firm lay over the Debit column on 50 of 50 rows) */
{
  const firm = 'Coolabah Ledger Advisers';
  const window = { bookForm: () => true, localStorage: { getItem: () => 'A' }, CBList: { isPhone: () => false, reform: () => {} }, BK: { dv: { r: { total: 1 } } }, bkDec: () => 2, tx: (word) => word, esc: (text) => String(text), dayBookSideLines: kind.dayBookSideLines, dayBookRowWords: (entry) => entry.what, bkPostedByText: (entry) => (entry.posted_by ? 'Made by ' + entry.posted_by.name : ''), CBBooksActing: { madeByWho: (entry) => (entry.posted_by ? entry.posted_by.name : ""), isShopName: (name) => name === firm } };
  vm.runInNewContext(read('role-names.js'), { window }); /* the firm's word has one home */
  vm.runInNewContext(read('cap-daybook-view.js'), { window });
  const what = window.CBDayRows.options(declared, 'AUD').columns.find((column) => column.key === 'desc');
  const drawn =(name) => what.cell({ entry_no: 'MJ/9', what: 'Bank statement 17 Dec 2026: PUMPHOUSE CARD PURCHASE', lines: [], posted_by: { name, firm, role: 'adviser' } });
  window.CBBooksActing.isFirm = () => true;
  const own = drawn(firm), other = drawn('Pat Lee');
  const byOwner = what.cell({ entry_no: 'MJ/10', what: 'Cash sale', lines: [], posted_by: null });
  assert.ok(own.includes('>Your firm</span>') && !own.includes('>' + firm) && !byOwner.includes('db-made-by'), 'in the firm\'s seat its own entry and the owner\'s look different, without the long name');
  assert.ok(own.includes('Made by ' + firm), 'it stays on the hover');
  assert.ok(other.includes('db-made-by'), 'another person is named');
  assert.ok(own.includes('>PUMPHOUSE CARD PURCHASE<'), 'the bank\'s words come first, the date stands in its own column');
  assert.ok(own.includes('Bank statement 17 Dec 2026: PUMPHOUSE'), 'the whole line stays on the hover');
  const opened = window.CBDayRows.options(Object.assign({}, declared, { next: () => '<p>lines</p>' }), 'AUD').next({ entry_no: 'MJ/9', what: 'Bank statement 17 Dec 2026: PUMPHOUSE CARD PURCHASE', lines: [] });
  assert.ok(opened.includes('Bank statement 17 Dec 2026: PUMPHOUSE CARD PURCHASE') && opened.endsWith('<p>lines</p>'), 'the opened row says the whole bank line, then what it said before');
}
console.log('books-daybook-rows: ok');
