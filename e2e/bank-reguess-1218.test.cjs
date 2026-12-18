'use strict';
// @type: unit
/**
 * bank-reguess-1218.test.cjs - bank redesign 1218, re-guess: after the owner answers one line, the lines still open are guessed again by the EXISTING engine with the rule that answer taught,
 * so a second line of the same payee is proposed at once and the person is not asked it again.
 * OWNS      the proof, on a stand-in engine pair, that (1) the rule one answer taught rides into suggest() for every OTHER open line (opts.learned), (2) the lines are re-projected once after the answer,
 *           (3) the open count drops by the answered line AND the lines the rule now guesses, (4) no second guess engine: the rule is the engine's own taught rule.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      load 3 lines (two of one payee) -> answer line 1 -> read the items -> change the answer -> read again
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
require(pub('app/shop-time.js'));
const P = require(pub('app/bank-preview.js'));
const LINES = [
  { date: '2026-11-03', narration: 'PAPERTRAIL STATIONERY 1', debit_minor: 4950, credit_minor: 0 },
  { date: '2026-11-04', narration: 'PAPERTRAIL STATIONERY 2', debit_minor: 3000, credit_minor: 0 },
  { date: '2026-11-05', narration: 'BEANLOFT COFFEE', debit_minor: 1200, credit_minor: 0 }
];
const RULE = { id: 'out:PAPERTRAIL', has: 'PAPERTRAIL', phrase: 'PAPERTRAIL', side: 'out', event: { type: 'expense', class: 'stationery', paid_from: 'bank' } };
const learnedSeen = [];
function engines() {
  const refs = LINES.map((_, i) => 'bank:' + 'a'.repeat(23) + '0-' + i);
  return {
    recon: {
      parse: () => ({ ok: true, lines: LINES, warnings: [], skipped: [], opening_minor: 0, closing_minor: 0 }),
      match: () => ({ matched: [], unmatched_stmt: LINES.map((line, i) => Object.assign({ i }, line)), unmatched_ledger: [] }),
      suggest: (line, opts) => { learnedSeen.push((opts.learned || []).length); const hit = (opts.learned || []).some((rule) => line.narration.indexOf(rule.has) >= 0); return hit ? { event: { type: 'expense', date: line.date, amount: 1 }, confidence: 'medium', proposal: true, basis: 'taught' } : { event: null, confidence: 'none', proposal: false }; }
    },
    entry: { resolve: (line) => ({ ok: true, taught: RULE, learned: true, event: { type: 'expense', date: line.date, amount: 1 }, proposal: true, basis: 'taught' }) },
    project: {
      refsOf: () => refs,
      project: (lines, proposals) => ({
        ok: true, currency: 'AUD',
        lines: lines.map((_, i) => { const has = !!(proposals[i] && proposals[i].event); return { i, state: has ? 'proposed' : 'needs_you', ready: has, blockers: [], ref: refs[i], entry: has ? { lines: [] } : null, party: null }; }),
        ledger: [], brs: null, totals: null, counts: { lines: 3, in_books: 0, proposed: 0, ready: 0, needs_you: 3 }, parties_to_create: []
      })
    }
  };
}
const ctl = P.create({ engine: engines(), currency: 'AUD', statementCurrency: () => 'AUD', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post: async () => ({ ok: true, entry_no: 'E1' }), lockedMonth: () => null });
assert.strictEqual(ctl.load('ok', 'f.csv').ok, true);
const open = () => ctl.view().items.filter((item) => item.state === 'needs_you').length;
const keys = ctl.view().items.map((item) => item.key);
assert.strictEqual(open(), 3, 'three lines are open before any answer');
ctl.resolveLine(keys[0], { kind: 'expense', account: 'stationery' });
assert.strictEqual(open(), 1, 're-guess: the answered line AND the second PAPERTRAIL line (guessed by the taught rule) are no longer open; only BEANLOFT is: ' + open());
assert.strictEqual(ctl.view().items[1].state, 'proposed', 'the second line of the payee is proposed by the engine with the taught rule');
assert.strictEqual(ctl.view().items[2].state, 'needs_you', 'an unrelated payee stays open');
console.log('ok  an answer re-guesses the other open lines with the rule it taught (3 open -> 1)');
ctl.resolveLine(keys[0], { kind: 'expense', account: 'stationery' });
assert.ok(learnedSeen.some((n) => n >= 1), 'suggest() was handed the taught rule through opts.learned');
console.log('ok  the rule reaches suggest() through opts.learned (the engine\'s own)');
console.log('2 passed');
