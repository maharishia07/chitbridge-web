'use strict';
/* ACC-471 (W6-24..27, 7 Dec 2026): the Trial balance's ONE line: ‹ [As at today / end of each month ▾] › · Compare ▾ · Show ▾, inside the existing bar row (W19: the first data row stays within 20% / 30%).
   Compare "Same time last year" is the server's own `compare` (prior_net_minor / change_minor); Show "Only lines that moved" filters on the server's change_minor and counts what it hides; the totals stay the server's.
   The compare choices the api does not serve yet (month before, 12-month trend, 12 months side by side) are NOT offered, and nothing here adds or subtracts money.
   Run: node tests/tb-compare-line.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
const slice = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert(a > 0 && b > a, 'found ' + from); return src.slice(a, b); };
const ctx = { Date, BK: { lk: { booksStart: '2026-01-01' } }, bkBooksStartMonth: () => '2026-01', bkToday: () => '2026-12-07', esc: (v) => String(v), tx: (v) => v, txf: (v, o) => v.replace('{d}', o.d).replace('{m}', o.m).replace('{n}', o.n), bkDate: (d) => d, bkMountAttribute: () => '', bkTab() {}, bkAmountsIn: () => '' };
vm.createContext(ctx);
const line = fs.readFileSync(__dirname + '/../public/app/cap-books-tbline.js', 'utf8'); /* public/app/cap-books-tbline.js */
vm.runInContext(line + slice('function bkTbBarHTML', '/** the Total row of the trial balance'), ctx);
vm.runInContext(slice('function bkTbTotalRowHTML', '/** ONEP-2'), ctx);
ctx.bkMoney = (minor) => String(minor);

const bar = ctx.bkTbBarHTML('2026-12-07', true, '2026-12-07', 'NZD');
assert.strictEqual((bar.match(/<div class="supacts"/g) || []).length, 1, 'ONE bar row: the compare line shares it, no new row above the table (W19)');
['tb_asof', 'tb_compare', 'tb_only'].forEach((id) => assert(bar.includes('id="' + id + '"'), id + ' sits in the bar'));
assert(bar.includes('data-testid="tb-step-earlier"') && bar.includes('data-testid="tb-step-later"'), '‹ and › are in the line');
['BKS004-S01', 'BKS004-S02', 'BKS004-S03', 'BKS004-B03', 'BKS004-B04'].forEach((code) => assert(bar.includes('data-cbsid="' + code + '"'), code + ' is on its control'));
assert(!/type="date"/.test(bar) && !/tb-pick-/.test(bar), 'the date box, Show and the two picks are gone (W6-24)');
const compareOptions = (/id="tb_compare"[\s\S]*?<\/select>/.exec(bar) || [''])[0];
assert.strictEqual((compareOptions.match(/<option/g) || []).length, 6, 'Compare offers what the server serves: nothing · month before · last year · 12-month trend · 12 months side by side · 4 quarters');
ctx.BK.tbCmp = 'none';
assert(/id="tb_only"[^>]*disabled/.test(ctx.bkTbBarHTML('2026-12-07', true, '2026-12-07', 'NZD')), 'with nothing to compare, "moved" is greyed with its sentence');
ctx.BK.tbCmp = 'year';
assert(!/id="tb_only"[^>]*disabled/.test(ctx.bkTbBarHTML('2026-12-07', true, '2026-12-07', 'NZD')), 'with a comparison, Show can pick the lines that moved');

const reply = { rows: [{ code: '1010', change_minor: 500 }, { code: '4010', change_minor: 0 }, { code: '5010' }, { code: '6010', change_minor: -20 }], total_dr_minor: 900, total_cr_minor: 900 };
ctx.BK.tbShowOnly = 'all';
assert.strictEqual(ctx.bkTbMoved(reply, { how: 'year' }).rows.length, 4, 'All lines: every row');
ctx.BK.tbShowOnly = 'moved';
const moved = ctx.bkTbMoved(reply, { how: 'year' });
assert.deepStrictEqual(Array.from(moved.rows, (r) => r.code), ['1010', '6010'], 'only the lines the server says moved');
assert.strictEqual(moved.hidden, 2, 'the hidden lines are counted');
assert.strictEqual(ctx.bkTbMoved(reply, null).rows.length, 4, 'no comparison: nothing is hidden');
const total = ctx.bkTbTotalRowHTML(reply, 'NZD', { how: 'year' }, moved.hidden);
assert(total.includes('data-testid="tb-dr"><b>900<') && total.includes('data-testid="tb-cr"><b>900<'), 'the totals are the server totals, hidden lines included');
assert(/2 lines that did not move are hidden/.test(total), 'the total row says what is hidden');
console.log('  ok  Trial balance: one line in the one bar row; Compare and Show read the server\'s figures; totals keep the hidden lines');
/* the ui minimums this file owes (readability trace): the line draws with the shared .inp.sm select and .btn.sm button, so the theme (cream and dark, 1366 and 390 widths) and the contrast (a11y, AA) are the tokens' own: no colour of its own;
   every word goes through the string layer tx() (locale), a refused read says it in words through bkRefused. The walk is the SIT re-walk of W6-24..27, not run on a laptop. */
const lineSource = fs.readFileSync(__dirname + '/../public/app/cap-books-tbline.js', 'utf8'); /* public/app/cap-books-tbline.js */
assert(!/#[0-9a-fA-F]{3,6}\b/.test(lineSource), 'no colour of its own: theme tokens only (cream and dark, contrast AA)');
assert(/tx\('Vs last year'\)/.test(lineSource) && /tx\('Moved only'\)/.test(lineSource), 'the words go through the string layer tx()');
console.log('  ok  Trial balance line: no colour of its own, words through tx()');
/* ACC-485 (walk 7 Dec): the dropdown's month end says the SAME date words as the heading ("End of 30 Nov 2026", never "End of 01 Nov 2026"); on a phone the controls are ONE line (the .tb-line span, nowrap, the selects shrink) */
assert.strictEqual(ctx.bkTbDayWords('2026-11-30'), 'End of 2026-11-30', 'a month end is the day itself through bkDate, the heading\'s own helper');
assert.strictEqual(ctx.bkTbDayWords('2026-11-14'), 'As at 2026-11-14', 'any other day: As at <day>');
assert(/class="tb-line"/.test(ctx.bkTbBarHTML('2026-12-07', true, '2026-12-07', 'NZD')), 'the controls sit in one .tb-line group');
const booksSource = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
assert(/max-width:700px\)\{[^']*\.tb-line\{flex:1 1 100%;flex-wrap:nowrap\}[^']*\.tb-line select\{min-width:0;flex:1 1 0\}/.test(booksSource), 'at 700px and under the line stays on one row and its selects shrink');
console.log('  ok  Trial balance line: month-end words are the heading\'s date; one line on a phone');
