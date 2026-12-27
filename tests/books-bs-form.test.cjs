/* tests/books-bs-form.test.cjs - the Balance sheet's new form (books-bs-form.js): off = today's page untouched; on = real dates as heads, one earlier day, change and % through the money unit, three figures on top.
 * HAND, case 1 (Harbour-Auto-Parts-2): bank 50,670.43 against 51,884.09 a month ago = -1,213.66 = -2.3%; capital 60,000.00 both; loss 9,329.57 against 8,115.91 = -1,213.66 = -15.0%; owns 50,670.43, owes 0.00, net 50,670.43.
 * HAND, case 2 (a liability, a year ago beside): bank 5,000.00 against 4,000.00; suppliers 1,100.00 against 0.00 (no %); net 3,900.00 against 4,000.00 = 100.00 less than a year ago.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8').split('\r\n').join('\n');
const books = src('app/cap-books.js');
const block = (name) => { const at = books.indexOf('function ' + name + '('), line = books.slice(at, books.indexOf('\n', at)); assert.ok(at >= 0, name); return /\}\s*(\/\*.*)?$/.test(line) ? line : books.slice(at, books.indexOf('\n}\n', at) + 3); };

function world(on) {
  const money = (minor) => (minor < 0 ? '-' : '') + 'A$' + (Math.abs(minor) / 100).toFixed(2);
  const ctx = { tx: (s) => s, esc: String, bkMoney: money, bkDate: (d) => d, bkToday: () => '2026-12-25', bkMountAttribute: () => '', bkDrillLink: (code, name) => code + ' · ' + name, bkBooksStart: () => '', bkSpan: (a, b) => a + ' to ' + b, bookForm: () => on, mounted: 0 };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['engine/money.js', 'app/ui-money.js'].forEach((f) => vm.runInContext(src(f), ctx, { filename: f }));
  vm.runInContext(['bkChangePct', 'bkSharePct', 'bkPctCell', 'bkFig', 'bkOverDot', 'bkChange', 'bkStRow', 'bkShownAsAt', 'bkBsShownDay', 'bkProfitWord', 'bkBsBalanced'].map(block).join('\n') + '\nfunction bkBsChart() { mounted++; }', ctx);
  vm.runInContext(src('app/books-bs-form.js'), ctx);
  return ctx;
}
const words = (html) => html.replace(/<\/(td|th)>/g, ' | ').replace(/<\/tr>/g, '\n').replace(/<[^>]+>/g, '');
const line = (code, name, now, month, year, more) => Object.assign({ code, name, amount_minor: now, prior_month_minor: month, prior_year_minor: year, group: null }, more);
const day = (at, assets, liabilities, equity, net) => ({ as_at: at, total_assets_minor: assets, total_liabilities_minor: liabilities, total_equity_minor: equity, total_liab_equity_minor: liabilities + equity, net_assets_minor: net });
const profit = (now, month, year) => line(null, 'Profit for the year to date', now, month, year, { role: 'profit_to_date' });
const one = {
  balanced: true, currency: 'AUD', asOf: '2026-12-25', shown_as_at: '2026-12-25', fy_from: '2026-07-01', groups: {},
  assets: [line('1500', 'Business bank account', 5067043, 5188409, null)], liabilities: [], equity: [line('3000', "Owner's capital", 6000000, 6000000, null), profit(-932957, -811591, null)],
  total_assets_minor: 5067043, total_liabilities_minor: 0, total_equity_minor: 5067043, total_liab_equity_minor: 5067043, net_assets_minor: 5067043,
  compare: { month: day('2026-11-25', 5188409, 0, 5188409, 5188409), year: { before_books: true } },
};

let ctx = world(true);
let table = words(ctx.cbBsForm.tableHTML(one));
for (const expected of ['Ledger | 2026-12-25 | 2026-11-25 | Change | % |', '1500 · Business bank account | A$50670.43 | A$51884.09 | -A$1213.66 | -2.3% |', "3000 · Owner's capital | A$60000.00 | A$60000.00 | A$0.00 | 0.0% |",
  'Loss for the year to date | -A$9329.57 | -A$8115.91 | -A$1213.66 | -15.0% |', 'Total equity | A$50670.43 | A$51884.09 | -A$1213.66 | -2.3% |', 'Total liabilities and equity | A$50670.43 | A$51884.09 | -A$1213.66 | -2.3% |', 'Total liabilities | A$0.00 | A$0.00 | A$0.00 |']) assert.ok(table.includes(expected), expected + '\n' + table);
const cards = words(ctx.cbBsForm.cardsHTML(one));
for (const expected of ['What the business ownsA$50670.43', 'What it owesA$0.00', 'Net assetsA$50670.43', 'A$1213.66 less than a month ago']) assert.ok(cards.includes(expected), expected + ' in ' + cards);

/* case 2: a liability, and a year ago beside; the change against last year on a ledger line is the server's own */
const two = {
  balanced: true, currency: 'AUD', asOf: '2026-12-25', shown_as_at: '2026-12-25', fy_from: '2026-07-01', groups: {},
  assets: [line('1500', 'Bank', 500000, 450000, 400000, { change_minor: 100000, change_bp: 2500 })], liabilities: [line('2100', 'Suppliers', 110000, 50000, 0, { change_minor: 110000, change_bp: null })], equity: [line('3000', 'Capital', 390000, 400000, 400000, { change_minor: -10000, change_bp: -250 })],
  total_assets_minor: 500000, total_liabilities_minor: 110000, total_equity_minor: 390000, total_liab_equity_minor: 500000, net_assets_minor: 390000,
  compare: { month: day('2026-11-25', 450000, 50000, 400000, 400000), year: day('2025-12-25', 400000, 0, 400000, 400000) },
};
ctx.cbBsForm.beside('year');
table = words(ctx.cbBsForm.tableHTML(two));
for (const expected of ['Ledger | 2026-12-25 | 2025-12-25 | Change | % |', '1500 · Bank | A$5000.00 | A$4000.00 | +A$1000.00 | +25.0% |', '2100 · Suppliers | A$1100.00 | A$0.00 | +A$1100.00 |', '3000 · Capital | A$3900.00 | A$4000.00 | -A$100.00 | -2.5% |', 'Total liabilities | A$1100.00 | A$0.00 | +A$1100.00 |' /* a rise says +, as on the profit and loss */]) assert.ok(table.includes(expected), expected + '\n' + table);
assert.ok(words(ctx.cbBsForm.cardsHTML(two)).includes('A$100.00 less than a year ago'));
assert.ok(ctx.cbBsForm.cardsHTML(two).includes('<small class="bsf-was">'), 'a real comparison is marked, so a seat may leave it to the table');
/* a sheet that does not balance says so beside the three figures; a balanced one does not */
assert.ok(!ctx.cbBsForm.cardsHTML(two).includes('does not balance'));
assert.ok(ctx.cbBsForm.cardsHTML(Object.assign({}, two, { balanced: false })).includes('⚠ does not balance'));
/* no earlier day in the books: one column, no sentence under Net assets */
const lone = Object.assign({}, one, { compare: { month: { before_books: true }, year: { before_books: true } } });
ctx.cbBsForm.beside('month');
assert.ok(words(ctx.cbBsForm.tableHTML(lone)).includes('Ledger | 2026-12-25 | \n'), words(ctx.cbBsForm.tableHTML(lone)));
assert.ok(words(ctx.cbBsForm.cardsHTML(lone)).includes('a month ago: before your books'), words(ctx.cbBsForm.cardsHTML(lone)));
ctx.cbBsForm.beside('year');
assert.ok(words(ctx.cbBsForm.cardsHTML(lone)).includes('a year ago: before your books'));
assert.ok(words(ctx.cbBsForm.cardsHTML(Object.assign({}, one, { compare: {} }))).includes('a year ago: could not be read'), 'the server sent nothing for that day');
assert.ok(!ctx.cbBsForm.cardsHTML(lone).includes('bsf-was') && !ctx.cbBsForm.cardsHTML(Object.assign({}, one, { compare: {} })).includes('bsf-was'), 'words about a missing or failed day are never marked for hiding');
ctx.cbBsForm.beside('month');
/* a sheet that balances whose net assets disagree with equity says that, not that it does not balance */
const off = words(ctx.cbBsForm.cardsHTML(Object.assign({}, one, { net_assets_ok: false })));
assert.ok(off.includes('Net assets do not agree with equity') && !off.includes('does not balance'), off);
/* each group keeps its total, on both days: two ledgers under Current assets, 3,000.00 + 2,000.00 against 2,500.00 + 2,000.00 */
const head = { code: 'CA', name: 'Current assets', amount_minor: 500000, prior_month_minor: 450000, prior_year_minor: null };
const grouped = Object.assign({}, one, { groups: { assets: [head] }, assets: [line('1500', 'Bank', 300000, 250000, null, { group: { code: 'CA' } }), line('1100', 'Debtors', 200000, 200000, null, { group: { code: 'CA' } })] });
assert.ok(words(ctx.cbBsForm.tableHTML(grouped)).includes('Total Current assets | A$5000.00 | A$4500.00 | +A$500.00 | +11.1% |'), words(ctx.cbBsForm.tableHTML(grouped)));
/* the common head lifts the bar out of the body: changing the choice then must not make a second box */
const made = [], removed = () => {};
const boxEl = { value: 'year' };
let barInBody = true;
const node = () => ({ remove: removed, style: {}, insertAdjacentHTML: (where, html) => made.push(html), closest: () => node(), set outerHTML(html) { made.push(html); } });
const drawn = { closest: () => node(), className: '', innerHTML: '' };
const body = { querySelector: (s) => (s === '[data-testid=bs-table]' ? drawn : s === '[data-testid=bs-compare]' ? (barInBody ? node() : null) : s === '[data-testid=bs-beside]' ? (barInBody ? boxEl : null) : s === '.bsf-cards' ? node() : null) };
ctx.cbBsForm.paint(body, two);
const boxes = () => made.filter((html) => html.includes('data-testid="bs-beside"')).length;
assert.strictEqual(boxes(), 1);
barInBody = false;
boxEl.onchange.call(boxEl);
assert.strictEqual(boxes(), 1, 'one box after the change');
assert.ok(words(drawn.innerHTML).includes('2025-12-25'), 'the table shows the year-ago day after the change');
/* off: today's page is drawn and nothing is touched */
ctx = world(false);
let touched = 0;
ctx.bkBsChart({ querySelector: () => { touched++; return null; } }, one);
assert.strictEqual(ctx.mounted, 1);
assert.strictEqual(touched, 0);
assert.ok(pageText('accounts.html').indexOf('/app/books-bs-form.js') > pageText('accounts.html').indexOf('/app/cap-books.js'), 'loaded after cap-books.js');
/* ACC-562/563: the bank was 200.00 overdrawn a month ago and holds 500.00 today; a float of 100.00 is truly nil. Two rows with one name, each says where the other stands, no percent on either; the float keeps its -100% */
const served = (minor, bp) => ({ month_change_minor: minor, month_change_bp: bp });
const sides = Object.assign({}, one, {
  assets: [line('1000', 'Business bank account', 50000, 0, null, Object.assign({ role: 'bank' }, served(50000, null))), line('1100', 'Cash float', 0, 10000, null, served(-10000, -10000))],
  liabilities: [line('1000', 'Business bank account', 0, 20000, null, Object.assign({ role: 'bank' }, served(-20000, null)))],
});
ctx.cbBsForm.beside('month');
const sided = words(ctx.cbBsForm.tableHTML(sides));
assert.ok(sided.includes('Business bank accountOverdrawn a month ago, see Liabilities | A$500.00 | A$0.00 | +A$500.00 | — |'), sided);
assert.ok(sided.includes('Business bank accountIn credit now, see Assets | A$0.00 | A$200.00 | -A$200.00 | — |'), sided);
assert.ok(/Cash float \| A\$0\.00 \| A\$100\.00 \| -A\$100\.00 \| -100\.0% \|/.test(sided), sided);
/* on the other side only a year ago: the month column says nothing about it, the year column says "a year ago", and the old form (both columns) too; on both days it says both */
const crossed = (month, year) => Object.assign({}, one, { compare: { month: day('2026-11-25', 0, 0, 0, 0), year: day('2025-12-25', 0, 0, 0, 0) },
  assets: [line('1000', 'Business bank account', 50000, month ? 0 : 30000, 0, { role: 'bank' })], liabilities: [line('1000', 'Business bank account', 0, month, year, { role: 'bank' })] });
assert.ok(!ctx.cbBsForm.tableHTML(crossed(0, 20000)).includes('see '), 'month beside: only the year-ago day differs');
ctx.cbBsForm.beside('year');
assert.ok(words(ctx.cbBsForm.tableHTML(crossed(0, 20000))).includes('Overdrawn a year ago, see Liabilities'), words(ctx.cbBsForm.tableHTML(crossed(0, 20000))));
const both = crossed(20000, 20000);
assert.ok(ctx.cbBsForm.sideNote(both.assets[0], both).includes('Overdrawn a month and a year ago, see Liabilities'), ctx.cbBsForm.sideNote(both.assets[0], both));
const yearOnly = crossed(0, 20000);
assert.ok(ctx.cbBsForm.sideNote(yearOnly.assets[0], yearOnly).includes('Overdrawn a year ago, see Liabilities'));
ctx.cbBsForm.beside('month');
/* as the server sends it: the overdrawn row's role is bank_od (a second bank has none until it is overdrawn).
   A: bank 1500 was overdrawn 1,481.00 a month ago, in credit today. B: bank 1501 was in credit 300.00, overdrawn 200.00 today. C: the GST ledger crossed too. D: bank 1502 did not. */
const od = { role: 'bank_od' };
const flat = served(0, null);
const cafe = Object.assign({}, one, {
  assets: [line('1500', 'Business bank account', 50000, 0, null, Object.assign({ role: 'bank' }, flat)), line('1501', 'Savings account', 0, 30000, null, flat),
    line('2300', 'GST', 4000, 0, null, flat), line('1502', 'Till float account', 900, 900, null, { role: 'bank' })],
  liabilities: [line('1500', 'Business bank account (overdrawn)', 0, 148100, null, Object.assign({}, od, flat)), line('1501', 'Savings account (overdrawn)', 20000, 0, null, Object.assign({}, od, flat)),
    line('2300', 'GST', 0, 5000, null, flat)],
});
const notes = (side, at) => ctx.cbBsForm.sideNote(cafe[side][at], cafe);
assert.ok(notes('liabilities', 0).includes('In credit now, see Assets'), 'A, the nil row: ' + notes('liabilities', 0));
assert.ok(notes('assets', 0).includes('Overdrawn a month ago, see Liabilities'), 'A, the live row: ' + notes('assets', 0));
assert.ok(notes('assets', 1).includes('Overdrawn now, see Liabilities'), 'B, the nil row: ' + notes('assets', 1));
assert.ok(notes('liabilities', 1).includes('In credit a month ago, see Assets'), 'B, the live row: ' + notes('liabilities', 1));
assert.ok(notes('assets', 2).includes('Under Liabilities a month ago') && notes('liabilities', 2).includes('Now under Assets'), 'C, never the bank\'s words: ' + notes('assets', 2) + notes('liabilities', 2));
assert.strictEqual(notes('assets', 3), '', 'D: the bank that did not cross says nothing');
const both4 = words(ctx.cbBsForm.tableHTML(cafe));
assert.ok(/Savings account \(overdrawn\)In credit a month ago, see Assets \| A\$200\.00 \| A\$0\.00 \| A\$0\.00 \| — \|/.test(both4), 'no percent on a crossed row: ' + both4);
/* a row nil today and nil in the column shown is left out, although the other earlier day holds a figure; totals are the server's and do not move */
const gone = Object.assign({}, two, { assets: two.assets.concat(line('1100', 'Old float', 0, 0, 10000)) });
assert.ok(!ctx.cbBsForm.tableHTML(gone).includes('Old float'), 'month beside: nil on both columns');
ctx.cbBsForm.beside('year');
assert.ok(ctx.cbBsForm.tableHTML(gone).includes('Old float'), 'year beside: it held 100.00 then');
ctx.cbBsForm.beside('month');
/* today's page has three day columns: a row says which of its days are nil and on which side it stands */
assert.strictEqual(ctx.cbBsForm.rowClass(gone.assets[1], 'assets'), 'bk-side-assets bk-nil-now bk-nil-month');
assert.ok(ctx.cbBsForm.nilEverywhere(line('1200', 'Empty', 0, 0, null)) && !ctx.cbBsForm.nilEverywhere(gone.assets[1]));
/* a group whose ledger crossed to the other side has a change and no percent; one that did not keeps its percent */
const group = { code: 'CA', name: 'Current assets', amount_minor: 0, prior_month_minor: 10000, prior_year_minor: null };
const moved = Object.assign({}, one, { groups: { assets: [group] }, assets: [line('1500', 'Bank', 0, 6000, null, { group: { code: 'CA' } }), line('1100', 'Debtors', 0, 4000, null, { group: { code: 'CA' } })], liabilities: [line('1500', 'Bank', 6000, 0, null)] });
assert.ok(words(ctx.cbBsForm.tableHTML(moved)).includes('Total Current assets | A$0.00 | A$100.00 | -A$100.00 | — |'), words(ctx.cbBsForm.tableHTML(moved)));
/* the server's highlight is taken for the column beside: the row is tinted AND its change cell carries the dot (never colour alone), with the figure's own sign */
const marked = ctx.cbBsForm.tableHTML(Object.assign({}, one, { assets: [line('1500', 'Bank', 50000, 1000, null, { month_change_minor: 49000, month_change_bp: 490000, month_change_over: true })] }));
assert.ok(marked.includes('bk-over'));
assert.ok(words(marked).includes('1500 · Bank | A$500.00 | A$10.00 | ● +A$490.00 |'), words(marked));
assert.equal((marked.match(/bk-over-dot/g) || []).length, 1, 'one dot, on the row the server marked: ' + words(marked));
console.log('books-bs-form: ok');
