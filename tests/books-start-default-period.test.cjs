'use strict';
/* PATTERN-A (walk 2 Dec 2026, W-51): the screens of one shop open on the SAME default window. The Day book (and the Ledgers chip) and the P&L opened on the
   financial year's first day (1 July) though the books started on 2 Dec. The one reader is the api's books_start (GET /periods, BK.lk.booksStart by bkPeriodsLoad);
   the one default is bkDbPeriod('fy') (cap-books.js), which bkRange, the P&L seed (bkPlSeed) and the P&L's custom start all take.
   HAND (AU shop, year starts 1 Jul 2026, today 3 Dec 2026): books start 2 Dec -> the window is 2 Dec - 3 Dec; no start known -> 1 Jul - 3 Dec (an older api);
   a start before the year (1 Mar) -> 1 Jul - 3 Dec (never earlier than the year); the start moves to 15 Nov -> the window moves to 15 Nov - 3 Dec.
   The BAS (cap-period.js peReturnSeeClaim) opens the Day book on the RETURN period's own days (the server's period start and end), and moves with it.
   Run: node tests/books-start-default-period.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const cap = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8').replace(/\r\n/g, '\n');
const per = fs.readFileSync(__dirname + '/../public/app/cap-period.js', 'utf8').replace(/\r\n/g, '\n');
const grab = (src, name) => { const m = new RegExp(String.raw`(?:async )?function ${name}\([^)]*\) \{[\s\S]*?\n\}\n`).exec(src); assert.ok(m, name + ' not found'); return m[0]; };
const code = ['bkBooksStart', 'bkDbPeriod', 'bkLastYearWithEntries', 'bkDbStep', 'bkRange', 'bkPlSeed', 'bkPlWindow', 'bkPlQuery'].map((n) => grab(cap, n)).join('') + /var BK_PL = \{[^}]*\};/.exec(cap)[0] + grab(per, 'peReturnSeeClaim');
function shop(start, search) {
  const ctx = { BK: { lk: start === undefined ? undefined : { booksStart: start } }, URLSearchParams, Object, Date, isNaN, location: { search: search || '' }, document: { getElementById: () => null }, bkToday: () => '2026-12-03', bkFyFrom: () => '2026-07-01', show() {}, PE_RET: { r: { period: { start: '2026-10-01', end: '2026-12-31' } } } };
  vm.createContext(ctx);
  vm.runInContext(code + '\nthis.db = bkDbPeriod; this.step = bkDbStep; this.range = bkRange; this.pl = BK_PL; this.query = bkPlQuery; this.see = peReturnSeeClaim;', ctx);
  return ctx;
}
const win = (r) => r.from + '..' + r.to;
for (const [start, want] of [['2026-12-02', '2026-12-02..2026-12-03'], [undefined, '2026-07-01..2026-12-03'], [null, '2026-07-01..2026-12-03'], ['2026-03-01', '2026-07-01..2026-12-03'], ['2026-11-15', '2026-11-15..2026-12-03']]) {
  const c = shop(start);
  assert.strictEqual(win(c.db('fy')), want, 'Day book opens on ' + want + ' for a start of ' + start);
  assert.strictEqual(win(c.range('db')), want, 'the date-range default (bkRange) is the same window');
  const q = c.query();
  const plWin = q.preset ? '2026-07-01..2026-12-03' : q.from + '..' + q.to;
  assert.strictEqual(plWin, want, 'the P&L opens on the same window for a start of ' + start + ' (query ' + JSON.stringify(q) + ')');
  if (want.startsWith('2026-07-01')) assert.deepStrictEqual(Object.assign({}, q), { compare: 'year', preset: 'ytd', step: 0 }, 'a year-start window keeps the owner default (ytd)');
}
const opened = shop('2026-12-02'), back = opened.step(opened.db('fy'), -1);
assert.strictEqual(win(back), '2025-07-01..2026-06-30', 'a step back from the opening window is the whole financial year before, not 2 Dec of last year');
assert.strictEqual(opened.step(opened.db('fy'), 1), null, 'nothing after this year');
const a = shop('2026-12-02'), b = shop('2026-11-15');
assert.notStrictEqual(win(a.db('fy')), win(b.db('fy')), 'the window moves when the books start moves (Day book)');
assert.notStrictEqual(a.query().from, b.query().from, 'the window moves when the books start moves (P&L)');
assert.strictEqual(win(shop('2026-12-02').db('today')), '2026-12-03..2026-12-03', 'a pick other than the opening window is untouched');
const addr = shop('2026-12-02', '?from=2026-01-01&to=2026-06-30');
assert.strictEqual(win(addr.range('db')), '2026-12-02..2026-12-03', 'an address window moves only the P&L');
assert.strictEqual(addr.query().from + '..' + addr.query().to, '2026-01-01..2026-06-30', 'a window carried in the address still wins on the P&L (ONEP-2)');
const bas = shop('2026-12-02'); bas.see();
assert.strictEqual(win(bas.BK.dbp), '2026-10-01..2026-12-31', 'the BAS opens the Day book on the return period own days');
const bas2 = shop('2026-12-02'); bas2.PE_RET.r.period = { start: '2026-07-01', end: '2026-09-30' }; bas2.see();
assert.strictEqual(win(bas2.BK.dbp), '2026-07-01..2026-09-30', 'and it moves when the return period moves');
/* the guard: the two screens take no default of their own (undo the fix and these go red) */
assert(!/from: from \|\| bkFyFrom\(\)/.test(cap), 'bkRange has no default of its own');
assert(!/query\.from = BK_PL\.from \|\| bkFyFrom\(\)/.test(cap), 'the P&L custom start has no default of its own');
assert(/needStart[\s\S]{0,200}bkPeriodsLoad\(\)\.then/.test(cap), 'the Day book and P&L tab wait for the books start');
console.log('  ok  Day book, P&L and the BAS door open on one default window; it moves with the books start');
