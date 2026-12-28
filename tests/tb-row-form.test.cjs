'use strict';
/**
 * tb-row-form.test.cjs - the Trial balance on one row (app/books-tb-row.js, switch word "tbrow"): off leaves today's page; on, every control of today's page has its place and no figure is made here.
 * No browser, made-up figures. String layer: every new word is in hi, ta, ar and fr.
 */
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '../public/app', file), 'utf8');

const set = [], exported = [];
let onParts = [];
Object.assign(global, {
  esc: (s) => String(s), tx: (s) => s, txf: (s, o) => s.replace('{d}', o.d), bkShownAsAt: (reply) => reply.shown_as_at, BK:{ tbCmp: undefined, tbShowOnly: 'all' },
  bookForm: (part) => onParts.indexOf(part) >= 0,
  CBTopRow: { html: (spec) => spec.menus.map((menu) => '[' + menu.key + ':' + (menu.panel || menu.options.map((o) => o[0]).join(',')) + ']').join(''), bind() {} },
  bkToday: () => '2026-12-27', bkTbDays: () => ['2026-12-27', '2026-11-30'], bkTbDayWords: (day) => 'D' + day, bkDate: (day) => 'B' + day,
  bkTbSet: (which, value) => set.push(which + '=' + value), bkTbExport: (from) => exported.push(from.value + ':' + from.getAttribute()),
  print: () => exported.push('print'),
  bkStmtCss: () => '', bkAmountsIn: (c) => 'All amounts in ' + c, bkTbTableClass: () => 'bk-tbm', bkTbPhoneCompareStyle: () => '',
  bkTbExtraHeads: (reply, comparison) => (comparison ? [{ t: 'Month before' }, { t: 'Change' }, { t: '%' }] : []),
  bkTbRowHTML: (row, reply, comparison) => '<tr data-code="' + row.code + '">' + (comparison ? '<td class="num" data-testid="tb-prior">' + row.prior_net_minor + '</td><td class="num">' + row.change_minor + '</td>' : '') + '</tr>',
  bkTbTotalRowHTML: (reply) => '<tr><td>T' + reply.total_dr_minor + '</td></tr>', bkTbLegend: () => 'LEGEND', bkOverNote: () => 'OVER',
  bkTable: (heads, rows, total) => '<table>' + heads.map((h) => h.t).join('|') + rows + total + '</table>'
});
/* the panel's buttons are the real top row's: the stand-in above keeps only the row's own drawing */
const stood = global.CBTopRow;
stood.pickButton = require(path.join(__dirname, '../public/app/top-row.js')).pickButton;
global.CBTopRow = stood;
const form = require(path.join(__dirname, '../public/app/books-tb-row.js'));

/* ── the switch ── */
assert.strictEqual(form.on(), false, 'off: today\'s page stands');
form.prepare();
assert.strictEqual(global.BK.tbCmp, undefined, 'off: nothing is changed');
onParts = ['tbrow'];
assert.strictEqual(form.on(), true);
form.prepare();
assert.strictEqual(global.BK.tbCmp, 'none', 'on: the page opens with no comparison');
assert.ok(read('books-form.js').includes('\'tbrow\''), 'the switch knows the word');

/* ── every control of today's page has its place ── */
const lines = [{ code: '1500', name: 'Bank', dr_minor: 5, cr_minor: 0, prior_net_minor: 5, change_minor: 0 }, { code: '1300', name: 'Customers', dr_minor: 9, cr_minor: 0, prior_net_minor: 0, change_minor: 9 }];
const answer = (over) => Object.assign({ reply: { total_dr_minor: 900 }, asOf: '2026-12-27', currency: 'AUD', comparison: null, monthly: false, moved: { hidden: 0, rows: lines }, ok: true }, over);
let html = form.html(answer());
assert.ok(/data-value="2026-11-30"/.test(html) && /data-tbr-date/.test(html) && /id="tb_asof" value="2026-12-27"/.test(html), 'the day: each month end, another day, and the day held for the next read');
assert.ok(html.includes('[compare:none,month,year,trend,side,quarters]'), 'a server without opening figures: Opening to closing is not offered');
assert.ok(form.html(answer({ reply: { total_dr_minor: 900, can_open_from: true } })).includes('[compare:none,open,month,year,trend,side,quarters]'), 'offered once the server says it can');
['print', 'pdf', 'csv'].forEach((word) => assert.ok(html.includes('data-value="' + word + '"'), word + ' is under Download'));
assert.ok(/data-testid="tb-balanced">✓ balances/.test(html) && html.includes('Debit, AUD') && html.includes('Credit, AUD') && html.includes('T900'), 'the server\'s verdict, currency (in the two column heads) and total');
assert.ok(!/data-tbr-only|tb-step-/.test(html), 'no arrows; "only changed" not offered without a comparison');
['code', 'ledger', 'debit', 'credit'].forEach((key) => assert.ok(html.includes('data-tbr-sort="' + key + '"'), key + ' orders from its heading'));
assert.ok(html.indexOf('data-code="1300"') < html.indexOf('data-code="1500"'), 'by code at first');
assert.ok(!/tbr-new/.test(html), 'no New without a comparison');
global.BK.tbCmp = 'month';
html = form.html(answer({ comparison: { how: 'month', as_at: '2026-11-27' } }));
assert.ok(/data-tbr-only/.test(html), 'offered while comparing');
assert.ok(html.includes('B2026-11-27'), 'the comparison is headed with the day the server answered');
assert.strictEqual((html.match(/data-testid="tbr-new"/g) || []).length, 1, 'New on the one line that had nothing before');
global.BK.tbCmp = 'side';
assert.ok(!/data-tbr-only/.test(form.html(answer())), 'not for the months, as today');

/* ── the page paints: every line, the printed day, nothing thrown ── */
html = form.html(answer({ reply: { total_dr_minor: 900, shown_as_at: '2026-12-31' } }));
assert.strictEqual((html.match(/data-code="/g) || []).length, 2, 'every line of the answer is drawn');
assert.ok(/data-testid="tbr-heading">Trial balance as at B2026-12-31</.test(html), 'paper says the day the server answered');
assert.ok(!html.includes('data-testid="tb-heading"'), 'not today\'s heading mark: books-head.js would treat this page as today\'s and wipe the heading buttons');
const listeners = [], head = { addEventListener() {}, querySelector: () => null };
const page = { innerHTML: '', addEventListener: (kind, run) => listeners.push([kind, run]), querySelector: (find) => (find === '.tbr-head' ? head : null), querySelectorAll: () => [] };
form.paint(page, answer());
assert.ok(/data-code="1500"/.test(page.innerHTML), 'painted into the page box');
const press = listeners.filter((item) => item[0] === 'click')[0][1];
const heading = { getAttribute: () => 'debit' };
press({ target: { closest: (find) => (find === '[data-tbr-sort]' ? heading : null) } });
press({ target: { closest: (find) => (find === '[data-tbr-sort]' ? heading : null) } });
assert.ok(page.innerHTML.indexOf('data-code="1300"') < page.innerHTML.indexOf('data-code="1500"'), 'a second press on Debit: largest first');
const changed = listeners.filter((item) => item[0] === 'change')[0][1];
const typed = (value) => changed({ target: { value, hasAttribute: (name) => name === 'data-tbr-date' } });
const before = set.length;
typed('0002-11-30');
typed('2027-01-01');
assert.strictEqual(set.length, before, 'a half typed year and a day to come repaint nothing');
assert.ok(read('books-print.js').includes('.tbr-bank'), 'the bank\'s words and buttons stay off paper');

/* ── a pick goes to the page's own doors ── */
global.BK.tbShowOnly = 'moved';
form.pick('compare', 'trend');
assert.strictEqual(global.BK.tbShowOnly, 'all', 'leaving a comparison of one day shows every line again');
form.pick('day', '2026-11-30');
form.pick('get', 'csv');
form.pick('get', 'pdf');
assert.deepStrictEqual(set, ['compare=trend', 'day=2026-11-30']);
assert.deepStrictEqual(exported, ['csv:tb', 'print']);

/* ── the file follows the screen's order (Debit, largest first, was pressed above) ── */
const held = { rows: lines };
let written = null;
global.BK.tbLast = held;
global.bkTbExport = () => { written = global.BK.tbLast.rows.map((row) => row.code); };
form.pick('get', 'csv');
assert.deepStrictEqual(written, ['1300', '1500']);
assert.strictEqual(global.BK.tbLast, held, 'the answer read is put back as it was');

/* ── Opening to closing: the days asked, the server's figures drawn, nothing added up ── */
Object.assign(global, { bkYearStart: () => 7, bkFyFrom: () => '2026-07-01', bkBooksStartMonth: () => '2026-07', bkMoney: (minor) => 'M' + minor, bkKind: null, bkTbKind: () => 'last_year', bkDrillLink: (code, name, tid, from, to) => '<a data-testid="tb-open-' + code + '" data-from="' + from + '" data-to="' + to + '">' + name + '</a>', bkTbCsvMoney: (minor) => String(minor), bkCsvCell: (cell) => String(cell) });
const period = require(path.join(__dirname, '../public/app/books-tb-period.js'));
global.BK.tbCmp = 'open';
global.BK.tbShowOnly = 'all';
global.BK.tbFrom = '';
assert.deepStrictEqual(form.query('2026-12-27'), { asOf: '2026-12-27', from: '2026-12-01', compare: 'none' }, 'the month so far, until another period is picked');
assert.strictEqual(period.fit('2026-06-01', '2026-12-27'), '2026-12-01', 'a first day of another year is never asked');
const offered = period.list('2026-12-27');
assert.deepStrictEqual(offered.slice(-3).map((item) => item.from + ' ' + item.to), ['2026-10-01 2026-12-27', '2026-07-01 2026-09-30', '2026-07-01 2026-12-27'], 'this quarter, last quarter, this year to date');
assert.strictEqual(offered.length, 9, 'six single months back to the books\' start, then three');
assert.ok(period.refusal('2026-06-01', '2026-07-31', '2026-12-27') && !period.refusal('2026-07-01', '2026-07-31', '2026-12-27') && period.refusal('0002-07-01', '2026-07-31', '2026-12-27'), 'other days: whole, in order, one year');
const figures = { from: '2026-12-01', shown_as_at: '2026-12-27', total_opening_dr_minor: 70, total_opening_cr_minor: 71, total_period_dr_minor: 30, total_period_cr_minor: 31, total_dr_minor: 80, total_cr_minor: 81, rows: [
  { code: '1300', name: 'Customers', opening_dr_minor: 50, opening_cr_minor: 0, period_dr_minor: 30, period_cr_minor: 0, dr_minor: 80, cr_minor: 0 },
  { code: '3000', name: 'Capital', opening_dr_minor: 0, opening_cr_minor: 20, period_dr_minor: 0, period_cr_minor: 0, dr_minor: 0, cr_minor: 20 }] };
html = form.html(answer({ reply: figures }));
assert.ok(/Opening B2026-12-01/.test(html) && /Closing B2026-12-27/.test(html), 'the columns name their days');
['opening', 'debit', 'credit', 'closing'].forEach((key) => assert.ok(html.includes('data-tbr-sort="' + key + '"'), key + ' orders from its heading'));
assert.ok(/data-testid="tb-opening">M20 Cr</.test(html) && /data-testid="tb-period-dr">–</.test(html), 'a side is said; nothing is a dash');
assert.ok(html.includes('M70 Dr<br>M71 Cr') && html.includes('data-testid="tb-dr">M80<'), 'the totals are the server\'s own, never added here');
assert.ok(html.includes('data-from="2026-12-01" data-to="2026-12-27"'), 'a line opens on the same days');
global.BK.tbShowOnly = 'moved';
html = form.html(answer({ reply: figures }));
assert.ok(!html.includes('tb-open-3000') && html.includes('1 lines that did not move') === false && html.includes('tb-open-1300'), 'only what had a debit or a credit');
global.BK.tbShowOnly = 'all';
assert.ok(form.html(answer({ reply: { rows: [] } })).includes('could not be read'), 'a server without opening figures is said, never drawn as nothing');
const file = period.csv(figures, figures.rows, '2026-12-27').split('\r\n');
assert.strictEqual(file[2], '3000,Capital,0,20,0,0,0,20', 'the file holds the same columns');
assert.strictEqual(file[0], 'Code,Ledger,Opening B2026-12-01 Dr,Opening B2026-12-01 Cr,Debit,Credit,Closing B2026-12-27 Dr,Closing B2026-12-27 Cr', 'headed with the days, as on screen');
global.bkCarriedWords = (carried) => 'rolled from ' + carried.from_year;
const carriedRow = [Object.assign({ carried: { from_year: '2025-26' } }, figures.rows[1])];
assert.ok(form.html(answer({ reply: Object.assign({}, figures, { rows: carriedRow }) })).includes('data-testid="tb-carried" style="display:block">rolled from 2025-26<'), 'retained earnings carry the computed roll\'s words');

/* ── string layer ── */
const words = (read('books-tb-row.js') + read('books-tb-period.js')).match(/\btx\('[^'\\]+'/g).map((call) => call.slice(4, -1)).filter((word) => word !== 'not yet matched to sales') /* today's page's word, in no pack yet */
  .concat(['Opening to closing', 'Opening {d}', 'Closing {d}', 'From', 'To', 'Code', 'Ledger', 'Debit', 'Credit', 'No comparison','Month before', 'Last year', '12-month trend', '12 months', '4 quarters', 'Print', 'Print or save as PDF', 'CSV file (Excel opens it)', '✓ balances', '⚠ does not balance']);
for (const lang of ['hi', 'ta', 'ar', 'fr']) {
  const CBSTR = { [lang]: {} };
  new Function('CBSTR', 'renderApp', read('strings-' + lang + '.js'))(CBSTR, () => {});
  assert.deepStrictEqual(words.filter((word) => !Object.prototype.hasOwnProperty.call(CBSTR[lang], word)), [], lang + ' lacks words of the Trial balance');
}
/* ── the bank's notes: a chip with no name stands only inside its own line ── */
require(path.join(__dirname, '../public/app/bank-tb-line.js'));
global.bkTbBankOptions = () => ({ canSign: true, money: (minor) => 'M' + minor, day: (day) => day, tx: (s) => s, txf: (s) => s, codes: {}, ids: 't-' });
const boxes = () => { const held = []; return { held, appendChild: (box) => held.push(box) }; };
global.document = { createElement: () => ({ innerHTML: '' }) };
const notes = (bank, codesShown) => {
  const above = boxes(), cells = {};
  codesShown.forEach((code) => { cells['[data-testid="tb-open-' + code + '"]'] = { parentNode: boxes() }; });
  const stand = Object.assign({}, page, { querySelector: (find) => (find === '.tbr-head' ? head : find === '[data-tbr-above]' ? above : cells[find] || null), querySelectorAll: () => [] });
  form.paint(stand, answer({ reply: { total_dr_minor: 900, bank } }));
  return { above: above.held.map((box) => box.innerHTML), inLine: Object.keys(cells).map((key) => cells[key].parentNode.held.map((box) => box.innerHTML).join('')) };
};
const never = (id, code, name) => ({ account_id: id, code, name, state: 'never' });
let seen = notes([never('a1', '1500', 'Made-up Harbour Bank'), never('a2', '1510', 'Made-up Hill Bank')], []);
assert.ok(seen.above[0].includes('Made-up Harbour Bank') && seen.above[1].includes('Made-up Hill Bank'), 'above the list each note names its account');
assert.ok(!seen.above.join('').includes('tbr-flag'), 'no nameless chip above the list');
seen = notes([never('a1', '1500', 'Made-up Harbour Bank')], ['1500']);
assert.ok(seen.inLine[0].includes('tbr-flag') && !seen.above.length, 'in its own line the short chip');
seen = notes([never('a1', '1500', 'Made-up Harbour Bank'), never('a2', '1500', 'Made-up Hill Bank')], ['1500']);
assert.ok(seen.inLine[0].includes('Made-up Harbour Bank') && seen.inLine[0].includes('Made-up Hill Bank'), 'two accounts under one ledger line are told apart by name');
delete global.document;

console.log('tb-row-form: ok');
