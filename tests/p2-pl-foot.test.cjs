/* tests/p2-pl-foot.test.cjs — Fable walk AU R4 (auditor lens, 28 Nov 2026) P2-13 and P2-3.
 * HAND (P2-13): income 10,000.00 less expenses 4,000.00 = profit 6,000.00: the P&L table ENDS on its bottom line "Profit 6,000.00" (a loss reads "Loss"), beside last year's profit when compared;
 *   with the custom dates in the picker the range line does not say the days again (one date statement), only "year to date" and the comparison;
 *   "Same days last year" chosen and no column came: the page says why (data-testid pl-no-compare); "No comparison" chosen: nothing said.
 * HAND (P2-3): the owner's screens and the client view say "Profit and loss" (never "P&L"); a firm seat keeps the client view's tab row on every statement screen.
 * GUARD: P2PL_MUTATE=row|dates|note|vocab go red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const M = process.env.P2PL_MUTATE || '';
let cap = read('public/app/cap-books.js'), html = pageText('accounts.html');
if (M === 'row') cap = cap.replace("    bkPlProfitRow(reply, comparison, currency)\n", "    ''\n");
if (M === 'dates') cap = cap.replace("var days = custom ? '' :", "var days = false ? '' :");
if (M === 'note') cap = cap.replace("if (BK_PL.compare === 'none') return '';", "return '';");
if (M === 'vocab') html = html.replace("['pl', 'Profit and loss'", "['pl', 'P&L'");
const NL = String.fromCharCode(10);
const fn = (name) => { const at = cap.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return cap.slice(at, cap.indexOf(NL + '}' + NL, at) + 2); };
const ctx = { BK_PL_FOOT_ON: true, esc: String, tx: (s) => s, BK_PL: { compare: 'year' }, bkFig: (m) => 'F' + m, bkChangePct: (b) => (b == null ? '' : 'P' + b), bkSharePct: (b) => (b == null ? '' : 'P' + b), bkSpan: (a, b) => a + '..' + b,
  bkStRow: (cls, label, cells) => cls + '|' + label + '|' + cells.map((c) => c.v).join(',') };
vm.createContext(ctx); vm.runInContext(fn('bkProfitWord') + fn('bkProfitShown') + fn('bkPlProfitRow') + fn('bkResultRowTag') + fn('bkResultIsRow') + fn('bkPlNoCompareNote') + fn('bkPlPickedWords') + fn('bkPlRangeHTML'), ctx);
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ok   ' + name); };
ok('P2-13: the table ends on Profit (Loss when negative), beside last year', () => {
  assert.ok(cap.includes('bkPlSectionTotal(reply, comparison, currency, \'expense\', tx(\'Total expenses\')) +' + NL + '    bkPlProfitRow(reply, comparison, currency)'), 'the row follows Total expenses');
  assert.strictEqual(ctx.bkPlProfitRow({ profit_minor: 600000, profit_share_bp: 6000 }, null, 'AUD'), 'bk-tot|Profit|F600000,P6000');
  assert.strictEqual(ctx.bkPlProfitRow({ profit_minor: -500, profit_share_bp: null }, { profit_minor: 100, profit_change_bp: -6000 }, 'AUD'), 'bk-tot|Profit (loss)|F-500,F100,,P-6000,');
});
ok('P2-13: custom dates are said once (in the picker); the preset line keeps its days', () => {
  const reply = { from: '2026-07-01', to: '2027-06-30' }, period = { through: '2026-11-29' };
  assert.strictEqual(ctx.bkPlRangeHTML(reply, period, null, true), 'year to date');
  assert.strictEqual(ctx.bkPlRangeHTML(reply, period, null, false), '2026-07-01..2026-11-29 · year to date');
  assert.ok(cap.includes('value="\' + esc(period.through || reply.to)'), 'the To box shows the day the figures run to');
});
ok('P2-13: a chosen comparison with no column says why; "No comparison" says nothing', () => {
  assert.ok(/data-testid="pl-no-compare">No comparison column/.test(ctx.bkPlNoCompareNote()));
  ctx.BK_PL.compare = 'none'; assert.strictEqual(ctx.bkPlNoCompareNote(), ''); ctx.BK_PL.compare = 'year';
});
ok('P2-3: one vocabulary — the menu row says Profit and loss', () => {
  assert.ok(html.includes("['pl', 'Profit and loss'"));
  assert.ok(!/\['pl', '📈', 'P&L'\]/.test(cap));
});
ok('P2-3: a firm seat keeps the client view tab row (Day book · Ledgers · Trial balance · Profit and loss · Balance sheet)', () => {
  assert.ok(html.includes("const SEAT_TAB_IDS = ['daybook', 'ledgers', 'tb', 'pl', 'bs']") && html.includes('seatTabsPaint(activeNav[0]);') && html.includes('seatTabsPaint(BK.tab);'));
  assert.ok(html.includes('data-testid="acc-seat-tab-${id}"') && html.includes('CBBooksActing.isFirm()') && html.includes('!SEAT_TABS_ON || !firm || !band'), 'owner gets none (the tab row is painted only for a firm seat: isFirm is false for the owner)');
});
console.log(n + ' passed');
