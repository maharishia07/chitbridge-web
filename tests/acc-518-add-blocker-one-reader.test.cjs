/* tests/acc-518-add-blocker-one-reader.test.cjs — ACC-518 (10 Dec 2026): what holds the Add button is said ONCE, by ONE helper (bankAddBlocker, cap-bank-opening.js).
 * HAND-COMPUTED  the finding's shop: the statement opens at A$5,000.00, the books show A$0.00, the opening question is unanswered, one fee line (A$22.00) is ready.
 *   blocker words = "First record the opening balance (A$5,000.00)"; the Add button is disabled and its title is those words; the summary's one button says those words;
 *   the row painter hook (bankRowBlocker) returns those words and the Record button. Answered (BANK_PAGE.openingOk, so bankOpeningFacts is null): no blocker, Add is live, no Record button.
 *   A reader who may not act (read-only) gets no summary button, so the banner stays (the question is never hidden without its button).
 * OWNS the proof of bankAddBlocker · bankAddBlockerButton · bankRowBlocker · bankSummaryRecord · bankAddReadyHtml's held title.   CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const opening = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening.js'), 'utf8').split('\r\n').join('\n');
function world(over) {
  const ctx = Object.assign({
    BANK_PAGE: {}, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), txn: (one, other, n) => (n === 1 ? one : other).replace('{count}', n),
    bkbE: (s) => String(s), bkbReadOnly: () => false, bkbReadyCount: () => 1, bankStoreGreySign: () => '', bankPrimaryGreyed: () => 'GREY', bankOpeningFacts: () => ({ offer: { minor: 500000, figure: 'A$5,000.00', start: '11 Dec' } }),
    bankAddButton: (state, label) => '<button data-testid="bank-sheet-open"' + state + '>' + label + '</button>'
  }, over || {});
  vm.createContext(ctx);
  vm.runInContext(opening + ';this.api = { bankAddBlocker, bankRowBlocker, bankSummaryRecord, bankAddReadyHtml };', ctx);
  return ctx;
}
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
const WORDS = 'First record the opening balance (A$5,000.00)';
ok('unanswered opening question: ONE sentence, read by the Add title, the row and the summary button', () => {
  const w = world();
  assert.strictEqual(w.api.bankAddBlocker().words, WORDS);
  const add = w.api.bankAddReadyHtml({});
  assert.ok(add.includes('disabled title="' + WORDS + '"'), 'Add is held and its title is the blocker: ' + add);
  assert.ok(!/Answer the question above first/.test(add));
  const row = w.api.bankRowBlocker();
  assert.strictEqual(row.words, WORDS);
  assert.ok(row.html.includes('data-testid="bank-row-record"') && row.html.includes(WORDS));
  assert.ok(w.api.bankSummaryRecord().includes('>' + WORDS + '<'), 'the summary button says the same words');
});
ok('answered (no facts): no blocker, Add is live, no Record button, no row hook text', () => {
  const w = world({ bankOpeningFacts: () => null });
  assert.strictEqual(w.api.bankAddBlocker(), null);
  assert.strictEqual(w.api.bankRowBlocker(), null);
  assert.strictEqual(w.api.bankSummaryRecord(), '');
  assert.ok(!/disabled/.test(w.api.bankAddReadyHtml({})));
});
ok('no offer (a worked-out opening): the blocker still names the account question, with no Record button', () => {
  const w = world({ bankOpeningFacts: () => ({ offer: null }) });
  assert.strictEqual(w.api.bankAddBlocker().words, 'First confirm this is the right bank account');
  assert.strictEqual(w.api.bankSummaryRecord(), '');
  assert.ok(w.api.bankAddReadyHtml({}).includes('title="First confirm this is the right bank account"'));
});
ok('a reader who may not act gets no summary button (so the summary keeps the banner)', () => {
  assert.strictEqual(world({ bkbReadOnly: () => true }).api.bankSummaryRecord(), '');
});
console.log('\n' + pass + ' passed');
