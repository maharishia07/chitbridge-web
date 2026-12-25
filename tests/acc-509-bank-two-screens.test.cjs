/* tests/acc-509-bank-two-screens.test.cjs — ACC-509 option A (10 Dec 2026): the Bank page opens on ONE summary (opens → closes, the status, ONE sentence, ONE button, Details, See all lines) and answers ONE line at a time.
 * HAND-COMPUTED  the finding's shop: books start 10 Dec, 5 lines dated 3-7 Dec (net -229.50), statement A$5,000.00 → A$4,770.50.
 *   Before the books start: the sentence is "Nothing to answer. These 5 lines are before your books start (10 Dec), so they belong in your opening balance.", the one button is "First record the opening balance (A$4,770.50)" (ACC-518: the blocker's words), no "to go".
 *   In the period with 3 of 5 still to answer: "3 of 5 lines to answer." and the button "Answer the lines".
 *   "See all 5 lines" gives back the list: bankTraversePaint answers false when the screen is 'all'.
 * OWNS the proof of bankSummaryHtml · bankTraversePaint · bankTraverseKeys (cap-bank-opening.js) and that the page asks them from bankPaintInstead.   CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const opening = app('cap-bank-opening.js');
const root = { esc: (s) => String(s), tx: (s) => s };
/* month words come from helpers.js monthNames (the one list; bank-band.js no longer carries its own) */
const monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
vm.runInNewContext(app('bank-band.js'), { globalThis: root, window: root, monthNames });
function world(over) {
  const parsed = { from: '2026-12-03', to: '2026-12-07', lines: [1, 2, 3, 4, 5].map((n) => ({ date: '2026-12-0' + (n + 2), debit_minor: 0, credit_minor: 100 })) };
  const ctx = Object.assign({
    BANK_PAGE: { parsed, curKey: 'k', tab: 'lines', stmtAcct: 'Business bank account' }, BKSH: { ctl: null, key: 'k' }, CBBankBand: root.CBBankBand, CBBankOpening: require('../public/app/bank-opening-offer.js'),
    tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), txn: (one, other, n, v) => (n === 1 ? one : other).replace('{count}', n).replace('{date}', (v || {}).date),
    bkbE: (s) => String(s), bkbFig: (m) => 'A$' + (m / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), /* the page's figure carries its thousands comma */ bkCur: () => 'AUD', bkDate: () => '10 Dec', bkbAcctName: () => 'Business bank account', bkbReadOnly: () => false, bkbMayAct: () => true, bkbSeatNoPost: () => '',
    bkbWrongAccountButton: () => '', bankMoreHtml: () => '', bankOpeningHtml: () => '', bankStatedOpening: () => ({ minor: 500000 }), bankFigures: () => ({ statement: 'A$4,770.50', books: 'A$0.00', gap: 'A$4,770.50', dir: '', nil: false }),
    bankLayout: () => {}, bkshKey: () => 'k', booksStartOf: () => '2026-12-10', bkToday: () => '2026-12-10', bkbCount: () => 0, bankStoreSignButton: () => '', bankOpeningFacts: () => null, bkshToAddItems: () => []
  }, over || {});
  ctx.BANK_PAGE.booksStart = ctx.booksStartOf(); /* cap-bank-opening.js declares its own booksStartOf, which reads BANK_PAGE.booksStart: a stand-in function would be overridden */
  if (!ctx.bkbEl) ctx.bkbEl = () => null; /* stand-in: no page body in a vm (bankTraverseAfter reads bk_body) */
  if (!ctx.CBBankWaiting) ctx.CBBankWaiting = { state: () => 'read' }; /* stand-in: the waiting list was read (bank-waiting.js) */
  if (!ctx.bkbToAnswer) ctx.bkbToAnswer = () => ctx.bkbCount('books'); /* stand-in for cap-bank.js bkbToAnswer with no Add sheet open: the page's own count of lines still to answer */
  if (!ctx.bankLineCounts) ctx.bankLineCounts = () => ({ toAdd: ctx.bkbCount('books'), ready: ctx.bkbCount('books') - ctx.bkbToAnswer(), waiting: ctx.bkbCount('waiting'), inBooks: ctx.bkbCount('matched') }); /* stand-in for cap-bank-rows.js bankLineCounts, from the same stand-in counts */
  vm.createContext(ctx);
  vm.runInContext(opening + ';this.api = { bankSummaryHtml, bankTraversePaint, bankTraverseKeys, bankBeforeStart, bankBeforeStartWords, bankSummaryButtonHtml };', ctx);
  return ctx;
}
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('before the books start: one sentence, one Record button, nothing "to go"', () => {
  const ctx = world({ bkbCount: (key) => (key === 'books' ? 0 : 0), bankOpeningFacts: () => ({ offer: { minor: 477050, figure: 'A$4,770.50', start: '10 Dec' } }) });
  const html = ctx.api.bankSummaryHtml(ctx.bankFigures());
  assert.ok(/Nothing to answer\. These 5 lines are before your books start/.test(html));
  assert.ok(/data-testid="bank-summary-held">First record the opening balance \(A\$4,770\.50\)/.test(html), 'the card says what holds Add once, in the blocker\'s words');
  const button = ctx.api.bankSummaryButtonHtml(ctx.bankFigures(), ctx.api.bankTraverseKeys()); /* the title row holds the button (bankSummaryPrimaryHtml wears it as bkp-pri) */
  assert.ok(/First record the opening balance \(A\$4,770\.50\)/.test(button) && /data-testid="bank-summary-record"/.test(button) && (button.match(/class="pri[ "]/g) || []).length === 1, 'ONE primary button: the Record button');
  assert.ok(!/to go|Unexplained/.test(html));
  assert.ok(/Statement A\$4,770\.50 · Your books A\$0\.00 · Difference A\$4,770\.50/.test(html), 'three labelled figures (mock 04), no unlabelled opens → closes range');
  assert.strictEqual((html.match(/class="pri[ "]/g) || []).length, 0, 'the card holds no primary: its one button is in the title row');
});
ok('in the period: "3 of 5 lines to answer." and the one button "Answer the lines"', () => {
  const ctx = world({ booksStartOf: () => '2026-12-01', bkbCount: (key) => (key === 'books' ? 3 : key === 'matched' ? 2 : 0), bkshToAddItems: () => [{ key: 'a' }, { key: 'b' }, { key: 'c' }], BKSH: { ctl: { view: () => ({}) }, key: 'k' } });
  const html = ctx.api.bankSummaryHtml(ctx.bankFigures());
  const button = ctx.api.bankSummaryButtonHtml(ctx.bankFigures(), ctx.api.bankTraverseKeys());
  assert.ok(/3 of 5 lines to answer\./.test(html) && /data-testid="bank-summary-answer"/.test(button) && !/bank-summary-record/.test(button + html));
  assert.deepStrictEqual(ctx.api.bankTraverseKeys(), ['a', 'b', 'c'], 'the keys are the Add sheet\'s own list');
});
ok('"See all lines" gives the list back (the page paints it), a statement with no figures keeps the old page', () => {
  const ctx = world();
  ctx.BANK_PAGE.screen = 'all'; ctx.BANK_PAGE.screenKey = 'k';
  assert.strictEqual(ctx.api.bankTraversePaint({}, ctx.BANK_PAGE.parsed), false);
  const res = {};
  ctx.BANK_PAGE.screen = 'summary';
  assert.strictEqual(ctx.api.bankTraversePaint(res, ctx.BANK_PAGE.parsed), true);
  assert.ok(/bank-summary/.test(res.innerHTML));
  const none = world({ bankFigures: () => null });
  assert.strictEqual(none.api.bankTraversePaint({}, none.BANK_PAGE.parsed), false);
});
ok('the page asks: bankPaintInstead hands a plain statement to bankTraversePaint', () => {
  assert.ok(/return typeof bankTraversePaint === 'function' && bankTraversePaint\(res, parsed\)/.test(opening));
});
console.log('\n' + pass + ' passed');
