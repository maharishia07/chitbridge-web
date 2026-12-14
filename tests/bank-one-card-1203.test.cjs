'use strict';
/* walk 3 Dec W-50 + W-49. W-50: the Bank statement-read screen says the opening mismatch ONCE (the question card: "This statement opens at …", with its two answers) and has ONE figures
   row (Statement · Your books · Difference) then the "lines to go" line; the "Right account?" facts do not say the opening again, the bar of lines, the currency note and "who shows
   more" sit behind More. The figures themselves are not touched. W-49: the not-ready badge reads "Not ready yet" with one hover line.
   MUTATION: each fix undone → red. Run: node tests/bank-one-card-1203.test.cjs (CI only; not on the laptop) */
const fs = require('fs'), assert = require('assert'), path = require('path');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
globalThis.esc = (s) => String(s == null ? '' : s); globalThis.tx = (s) => s; globalThis.monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const Band = require(path.join(ROOT, 'public/app/bank-band.js'));
const fig = ({ label, value }) => '<span class="fig" data-label="' + label + '">' + value + '</span>';
const parsed = { opening_minor: 2000000, from: '2026-12-02', to: '2026-12-03', lines: [{ balance_minor: 1, credit_minor: 55000, debit_minor: 0 }, { balance_minor: 2, credit_minor: 0, debit_minor: 1500 }], warnings: [] };
const facts = (extra) => Object.assign({ parsed, check: null, fmt: (m) => 'A$' + (m / 100).toFixed(2), currency: 'AUD', statementCurrency: 'AUD', booksOpening_minor: 0, accountNumber: '', previous: null }, extra || {});
const band = (skip, compact) => Band.html({ tid: 'bank-finish', labelKit: { figure: fig }, account: 'Business bank account', from: parsed.from, to: parsed.to, count: 2, currency: 'AUD', compact: compact, right: Band.rightAccount(facts({ skipOpening: skip })),
  statement: 'A$20,535.00', books: 'A$0.00', difference: 'A$20,535.00', differenceWords: 'The bank shows A$20,535.00 more', toGo: 2, inBooks: 0, total: 2, unexplained: 'A$20,000.00', nil: false });
const count = (h, re) => (h.match(re) || []).length;
ok('W-50 the opening mismatch is not said again in the band when the question card asks it (skipOpening)', () => {
  const h = band(true, true);
  assert.strictEqual(count(h, /differs from your books/g), 0, 'no second "differs from your books"');
  assert.ok(!/data-check="opening"/.test(h));
});
ok('W-50 both ways: without the question card the band still says the opening (the demo and a page with no question)', () => {
  assert.strictEqual(count(band(false, false), /differs from your books/g), 1);
});
ok('W-50 one figures row (3 figures), one lines-to-go line; the bar, the currency note and "who shows more" are not in the band', () => {
  const h = band(true, true);
  assert.strictEqual(count(h, /class="fig"/g), 3);
  assert.strictEqual(count(h, /bank-finish-togo/g), 1);
  assert.ok(!/bb-progress|bank-finish-progress|bank-finish-currency|bank-finish-dir|All amounts in/.test(h), h);
  assert.ok(/Statement[^]*Your books[^]*Difference/.test(h) && /A\$20,535\.00/.test(h), 'the figures are unchanged');
  /* ACC-510 (#1116, 10 Dec): with a Difference tile the go row no longer says "Unexplained" a second time (the two said the same thing) */
  assert.ok(!/Unexplained/.test(h), 'Unexplained is not said beside a Difference tile');
});
ok('W-50 the small print is behind More: detailsHtml carries the currency, lines in the books and who shows more, once each', () => {
  const d = Band.detailsHtml({ currency: 'AUD', total: 2, inBooks: 0, differenceWords: 'The bank shows A$20,535.00 more', tid: 'bank-finish' });
  assert.strictEqual(count(d, /All amounts in/g), 1); assert.strictEqual(count(d, /0 of 2 in your books/g), 1); assert.strictEqual(count(d, /The bank shows/g), 1);
  const page = read('app/cap-bank.js');
  /* what More is handed (not the call text): the band's details exactly once, after the "Right account?" place (ACC-509) */
  const opening = read('app/cap-bank-opening.js'), start = opening.indexOf('function bankBandActsHtml('), src = opening.slice(start, opening.indexOf('\n}\n', start) + 3);
  const ctx = { BANK_PAGE: { brs: null, tab: 'lines' }, CBBankBand: Band, bankPrimaryHtml: () => '', bankBandDetails: () => d, bankMoreHtml: (worked, store, details) => '<menu>' + details + '</menu>' };
  require('vm').createContext(ctx); require('vm').runInContext(src + ';this.out = bankBandActsHtml({});', ctx);
  assert.strictEqual(count(ctx.out, /All amounts in/g), 1); assert.strictEqual(count(ctx.out, /0 of 2 in your books/g), 1); assert.ok(ctx.out.indexOf(Band.RIGHT_SLOT) >= 0 && ctx.out.indexOf(Band.RIGHT_SLOT) < ctx.out.indexOf('All amounts in'), 'the Right account place comes first, the small print follows');
  assert.ok(/skipOpening: !!bankOpeningFacts\(\)/.test(page) && /compact: true/.test(page));
});
ok('W-50 the sign-off reason does not repeat the mismatch while the question card is up', () => {
  assert.ok(/!\(typeof bankOpeningFacts === 'function' && bankOpeningFacts\(\)\)/.test(read('app/cap-bank-signoff.js')));
});
ok('W-49 the badge says "Not ready yet" and its hover says what to do; an entry may carry its own `works` line', () => {
  const shell = read('app/shell.js');
  assert.ok(/unfinishedShort: 'Not ready yet'/.test(shell) && !/unfinishedShort: 'Being finished'/.test(shell));
  assert.ok(/unfinishedHow: 'Open it to see what works today\.'/.test(shell) && /entry && entry\.works/.test(shell));
});
console.log('6 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
