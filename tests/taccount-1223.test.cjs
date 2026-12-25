/* tests/taccount-1223.test.cjs — the T-account view of a ledger (23 Dec 2026, BKS030).
 * HAND-COMPUTED  bank: opening 8,000.00 Dr; lines Dr 990.00; Cr 110.00 + 1,320.00 + 12.00 + 330.00 + 2,000.00 = 3,772.00 → closing 8,000 + 990 − 3,772 = 5,218.00 Dr
 *   debit side: b/d 8,000.00 + 990.00 = 8,990.00; credit side: 3,772.00 + c/d 5,218.00 = 8,990.00; b/d 5,218.00 under the double rule.
 *   a Cr balance: opening 0, Cr 500.00, Dr 200.00 → closing 300.00 Cr: debit side 200.00 + c/d 300.00 = 500.00 = credit side 500.00.
 * GUARD: put a debit on the right, or c/d on the heavier side, or drop the mismatch words, and this fails.   CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-taccount.js'), 'utf8');
const ctx = { window: { CBMoney: require('../public/engine/money.js') }, esc: String, escJs: String, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), bkDate: String, bkMoney: (m) => (m / 100).toFixed(2), BK_CASHBANK: /^1[45]\d\d/, BK: { lt: { sel: { code: '1500' } } }, bkLgOtherWords: (l) => (l.other && l.other.name) || '', bkEntryHeadWord: () => 'Entry', txn: (one, other, n) => (n === 1 ? one : other).replace('{count}', n) };
vm.createContext(ctx); vm.runInContext(src + '\nthis.f = { bkTSplit, bkTHTML };', ctx);
const mk = (dr, cr, extra) => Object.assign({ date: 'd', dr_minor: dr, cr_minor: cr, entry_no: 'E', entry_id: 'id' + dr + cr }, extra || {});
const bank = { opening_minor: 800000, closing_minor: 521800, account: { code: '1500', name: 'Bank' }, from: 'a', to: 'b', lines: [mk(99000, 0), mk(0, 11000), mk(0, 132000), mk(0, 1200), mk(0, 33000), mk(0, 200000, { other: { code: '1510', name: 'Savings' } })] };
const s = ctx.f.bkTSplit(bank, 'AUD');
assert.ok(s.debit.every((x) => x.line.dr_minor > 0) && s.credit.every((x) => x.line.cr_minor > 0), 'a debit is never on the right');
assert.strictEqual(s.totals.debit, 899000); assert.strictEqual(s.totals.credit, 899000); assert.ok(s.balanced);
assert.deepStrictEqual([s.opening.side, s.carriedDown.side, s.closing.side, s.closing.minor], ['debit', 'credit', 'debit', 521800], 'Dr balance: b/d left, c/d right, b/d under the rule on the left');
assert.strictEqual(s.closing.minor, bank.closing_minor, 'the T closing is the Statement closing, the same read');
const cr = ctx.f.bkTSplit({ opening_minor: 0, closing_minor: -30000, lines: [mk(0, 50000), mk(20000, 0)] }, 'AUD');
assert.deepStrictEqual([cr.carriedDown.side, cr.closing.side, cr.totals.debit, cr.totals.credit, cr.balanced], ['debit', 'credit', 50000, 50000, true], 'Cr balance: c/d left, b/d right');
const bad = ctx.f.bkTSplit({ opening_minor: 0, closing_minor: 1, lines: [mk(100, 0)] }, 'AUD');
assert.ok(!bad.balanced); const html = ctx.f.bkTHTML(bank, bad, 'AUD', 'tac', null);
assert.ok(/tac-mismatch/.test(html) && /do not agree/.test(html), 'a mismatch is said in words, with no balancing figure');
assert.ok(/Show the other side/.test(ctx.f.bkTHTML(bank, s, 'AUD', 'tac', null)), 'a contra line offers the other side');
console.log('taccount-1223: ok');
