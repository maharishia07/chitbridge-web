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
/* 25 Dec, Sunday path: ACC-554 (every line opens), ACC-555 (money in / out on bank and cash only), ACC-557 (the period row stays; opening and closing said) */
const draw = (code, opening, closing, lines) => { const reply = { account: { code, name: 'L' }, opening_minor: opening, closing_minor: closing, lines, from: 'a', to: 'b' }; return ctx.f.bkTHTML(reply, ctx.f.bkTSplit(reply, 'AUD'), 'AUD', 'tac', null); };
const row = /<div class="tac-row"[^>]*data-testid="tac-debit-0"[^>]*>/.exec(draw('6080', 0, 5000, [mk(5000, 0)]))[0];
assert.ok(/data-chit="" onclick="bkTPress\(this\)"/.test(row) && /tabindex="0"/.test(row) && /onkeydown="bkTKey\(event,this\)"/.test(row), 'a line with no chit opens by press and by keyboard');
assert.ok(/data-chit="c1" onclick="bkTPress\(this\)"/.test(draw('6080', 0, 5000, [mk(5000, 0, { source_chit_id: 'c1' })])), 'a chit line keeps its sheet');
for (const code of ['6080', '2100', '2210']) { const t = draw(code, 0, 0, []); assert.ok(!/money (in|out)/.test(t) && />Debit<\/div>/.test(t) && />Credit<\/div>/.test(t), 'no money words on ' + code); }
for (const code of ['1400', '1500']) assert.ok(/Debit · money in/.test(draw(code, 0, 0, [])) && /Credit · money out/.test(draw(code, 0, 0, [])), 'money words on ' + code);
const month = draw('1500', 5200012, 5108843, [mk(0, 91169)]);
assert.ok(/Balance b\/d \(opening balance\)/.test(month) && /Balance c\/d \(closing balance\)/.test(month) && /Balance b\/d \(next period’s opening\)/.test(month), 'the carried lines say which balance');
assert.ok(!/opening balance/.test(draw('6080', 0, 5000, [mk(5000, 0)])), 'a ledger that opens at zero has no opening line');
const el = () => ({ style: {}, classList: { has: false, toggle(name, on) { this.has = on; } }, innerHTML: '', hidden: true });
const nodes = { lg_out: el(), lg_pager: el(), lg_t: el(), lg_t0: el(), lg_t1: el() };
const page = { document: { getElementById: (id) => nodes[id] }, BK: { lt: { sel: { code: '1500' } } }, cbStoreRead: () => 'T', esc: String };
vm.createContext(page); vm.runInContext(src + '\nbkTPaint = function () {};\nbkTApply();', page);
assert.ok(nodes.lg_out.style.display === '' && nodes.lg_out.classList.has, 'the T keeps the Statement grid for its head row');
assert.ok(/#lg_out\.lg-tview > :not\(\.cbl-title\)\{display:none/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-taccount.css'), 'utf8')), 'only the head row shows');
console.log('taccount-1223: ok');
