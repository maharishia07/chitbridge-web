'use strict';
// @type: unit
/**
 * bank-firm-access-1222.test.cjs - path check run 2 (22 Dec 2026), reds E and D: the Bank page never asks for what the server refuses the seat, and shows the statement's own opening.
 *
 * OWNS      the proof that (1) the read-only seat (auditor) makes NO call to GET /bank/rules or GET /bank/answers while the owner's and the adviser's seat still do, (2) the summary's
 *           figure row draws "Statement opens" from bankFigures().opening only when the file states an opening, nothing computed there, (3) bankFigures() reads that opening from the parsed statement.
 * HAND FIGURES  statement opening 2,082,250 minor = A$20,822.50 (sign-off hand figure FIG-r51); closing 2,157,400 minor = A$21,574.00.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

function seatRun(readOnly) {
  const calls = [];
  const ctx = vm.createContext({
    api: async (key) => { calls.push(key); return key === 'booksBankRules' ? { kept: true, rules: [], total: 0 } : { answers: [] }; },
    bkbReadOnly: () => readOnly, bkshStatementAccount: () => ({ code: '1500' }), bkQuiet: () => {}, cbRefusalSaid: (f, w) => w, tx: (t) => t, bkbSave: () => {}, bankStoreDayOf: (x) => x, bkbCountry: () => 'AU'
  });
  vm.runInContext(app('cap-bank-rules.js'), ctx, { filename: 'cap-bank-rules.js' });
  vm.runInContext(app('bank-answers.js'), ctx, { filename: 'bank-answers.js' });
  return vm.runInContext('Promise.all([bkrLoad(), bkaLoad()])', ctx).then((out) => ({ calls, out }));
}
(async () => {
  const auditor = await seatRun(true);
  assert.deepStrictEqual(auditor.calls, [], 'the auditor seat asks for neither the rules nor the answers');
  assert.strictEqual(auditor.out[0], null);
  ok('auditor seat: no call to /bank/rules or /bank/answers (the api refuses both)');
  const owner = await seatRun(false);
  assert.deepStrictEqual(owner.calls.slice().sort(), ['booksBankAnswers', 'booksBankRules']);
  ok('owner/adviser seat: both reads still made');

  const ctx = vm.createContext({ tx: (t) => t, bkbE: String });
  vm.runInContext(app('bank-summary-figures.js'), ctx, { filename: 'bank-summary-figures.js' });
  const html = (figures) => vm.runInContext('bankSummaryFiguresHtml(' + JSON.stringify(figures) + ')', ctx);
  const withOpening = html({ opening: 'A$20,822.50', statement: 'A$21,574.00', books: 'A$21,574.00', gap: 'A$0.00', unexplained: 'A$0.00', toAdd: 0 });
  assert.ok(/data-testid="bank-summary-opens"><small>Statement opens<\/small><b>A\$20,822\.50<\/b>/.test(withOpening) && /class="bsf bsf-4"/.test(withOpening));
  assert.ok(withOpening.indexOf('bank-summary-opens') < withOpening.indexOf('bank-summary-closes'));
  ok('opening stated: a fourth cell "Statement opens" A$20,822.50 before "Statement closes"');
  const without = html({ opening: '', statement: 'A$21,574.00', books: 'A$21,574.00', gap: 'A$0.00', unexplained: 'A$0.00', toAdd: 0 });
  assert.ok(!/bank-summary-opens|bsf-4/.test(without));
  ok('no opening stated: three cells as before');
  const code = app('bank-summary-figures.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/figures\.[a-zA-Z]+\s*[-+*/]|[-+*/]\s*figures\./.test(code));
  ok('nothing is computed in the figure row');

  const body = /function bankFigures\(\) \{[\s\S]*?\n\}\n/.exec(app('cap-bank.js'));
  assert.ok(body, 'bankFigures found');
  const figCtx = vm.createContext({ BANK_PAGE: { brs: { ok: true, bank_balance_minor: 2157400, book_balance_minor: 2157400, gap_minor: 0, difference_minor: 0 }, parsed: { opening_minor: 2082250 } }, bkbFig: (m) => ({ 2082250: 'A$20,822.50', 2157400: 'A$21,574.00' })[m], tx: (t) => t, txn: (a) => a, bkbCount: () => 0, bankLineCounts: () => ({ open: 0, toAdd: 0, inBooks: 0 }), CBBankBand: { differenceWords: () => '' } });
  vm.runInContext(body[0], figCtx);
  const figures = vm.runInContext('bankFigures()', figCtx);
  assert.strictEqual(figures.opening, 'A$20,822.50'); assert.strictEqual(figures.statement, 'A$21,574.00');
  ok('bankFigures: opening 2,082,250 minor reads A$20,822.50 beside the closing');
  figCtx.BANK_PAGE.parsed = { opening_minor: null, opening_worked_minor: 5 };
  assert.strictEqual(vm.runInContext('bankFigures()', figCtx).opening, '');
  ok('bankFigures: no stated opening (a worked one is not shown as stated) reads empty');
  console.log(ran + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
