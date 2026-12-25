'use strict';
/**
 * tests/daybook-group-index-1225.test.cjs - the Day book froze the tab 25-30 s on a shop with many days (25 Dec): every group head walked every day again and formatted a label for each.
 *  - identical totals: the old per-group walk (kept here as the oracle) and the indexed readers give the same Dr, Cr and entry count for every day, week and month of a 420-day answer, a bad day (no Dr and Cr) included.
 *  - cost: drawing 400 days formats a date a few times per day, never days x days, and the pass takes under 300 ms at the browser's cost per format.
 *  - a new server answer is read afresh.
 * Run: node tests/daybook-group-index-1225.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', ...name.split('/')), 'utf8').split('\r\n').join('\n');
const src = read('app/cap-books.js');
const fn = (name) => { const i = src.indexOf('\nfunction ' + name + '('); assert.ok(i >= 0, 'missing ' + name); const j = src.indexOf('\n}\n', i + 1); return src.slice(i, j + 3); };

globalThis.window = globalThis; globalThis.ui = { words: (w) => w, escape: (t) => t, style() {} };
globalThis.CBMoney = require('../public/engine/money.js');
vm.runInThisContext(read('engine/locale.js'));
const realLocale = globalThis.CBLocale;
/* a date format in the timing check costs what it costs in the browser, about 0.25 ms (a CPU profile of this screen, 25 Dec); node's own cost differs tenfold from box to box, so it is not timed */
const BROWSER_FORMAT_MS = 0.25;
const spin = (ms) => { const end = process.hrtime.bigint() + BigInt(Math.round(ms * 1e6)); while (process.hrtime.bigint() < end); };
let timed = false;
vm.runInThisContext(read('app/ui-field.js'));
vm.runInThisContext(read('app/ui-money.js'));
let dates = 0;
const box = { CBUiMoney: vm.runInThisContext('CBUiMoney'), CBLocale: { date: (d, o) => { dates++; if (!timed) return realLocale.date(d, o); spin(BROWSER_FORMAT_MS); return String(d); } }, BK: { dv: {} }, tx: (x) => x, txf: (s, o) => s.replace('{n}', o.n), txn: (a, b, n) => (n === 1 ? a : b).replace('{count}', n), bkMoney: (v) => (v / 100).toFixed(2), BK_DV_GROUPS: [] };
vm.createContext(box);
vm.runInContext(['bkDvFmt', 'bkDvKeyOf', 'bkDvGroupOf', 'bkDvByGroup', 'bkDvAddDrCr', 'bkDvGroupDrCr', 'bkDvGroupEntries', 'bkDvGroupSummary', 'bkDvGroupBy', 'bkDvGroup'].map(fn).join(''), box);

const day = (n) => new Date(Date.UTC(2025, 6, 1) + n * 864e5).toISOString().slice(0, 10);
function answer(days, badAt) {
  const drcr = {}, entries = {};
  for (let n = 0; n < days; n++) {
    drcr[day(n)] = { dr_minor: 1000 + n * 37, cr_minor: 1000 + n * 37 };
    entries[day(n)] = 1 + (n % 3);
  }
  if (badAt !== undefined) drcr[day(badAt)] = { dr_minor: 10.5, cr_minor: 10.5 };
  return { drcr_by_day: drcr, entries_by_day: entries, currency: 'AUD' };
}
/* the oracle: the readers as they were before the index, walking every day for every group */
function oldDrCr(a, mode, key) {
  let total = { dr: 0, cr: 0 };
  Object.keys(a.drcr_by_day).filter((d) => box.bkDvKeyOf(d, mode) === key).forEach((d) => {
    const one = a.drcr_by_day[d] || {}, dr = total && box.CBUiMoney.wholeOp('addWhole', total.dr, one.dr_minor || 0, 'AUD'), cr = total && box.CBUiMoney.wholeOp('addWhole', total.cr, one.cr_minor || 0, 'AUD');
    total = dr == null || cr == null ? null : { dr, cr };
  });
  return total;
}
const oldCount = (a, mode, key) => Object.keys(a.entries_by_day).reduce((s, d) => (box.bkDvKeyOf(d, mode) === key ? s + Number(a.entries_by_day[d] || 0) : s), 0);
const plain = (x) => JSON.parse(JSON.stringify(x));

check('the same Dr, Cr and count as the old walk for every day, week and month of 420 days, a bad day included', () => {
  const a = answer(420, 200);
  box.BK.dv.r = a;
  let groups = 0, nulls = 0;
  for (const mode of ['day', 'week', 'month']) {
    const keys = new Set(Object.keys(a.entries_by_day).map((d) => box.bkDvKeyOf(d, mode)).concat('1999-01-04'));
    for (const key of keys) {
      const now = box.bkDvGroupDrCr(mode, key, 'AUD');
      assert.deepStrictEqual(plain(now), oldDrCr(a, mode, key), mode + ' ' + key);
      assert.strictEqual(box.bkDvGroupEntries(mode, key), oldCount(a, mode, key), mode + ' ' + key);
      groups++;
      if (now === null) nulls++;
    }
  }
  assert.ok(groups > 480 && nulls === 3, groups + ' groups, ' + nulls + ' with no Dr and Cr (the bad day, its week, its month)');
});
check("a new server answer is read afresh, never the last one's totals", () => {
  box.BK.dv.r = answer(3);
  const first = box.bkDvGroupEntries('month', '2025-07');
  box.BK.dv.r = answer(5);
  assert.ok(box.bkDvGroupEntries('month', '2025-07') > first);
});
/* one full draw of a fresh 400-day answer: every row's group, every group's head */
function drawMs(days) {
  box.BK.dv.r = answer(days);
  dates = 0;
  const group = box.bkDvGroup(null, 'AUD');
  const began = process.hrtime.bigint();
  for (let n = 0; n < days; n++) {
    const by = group.by({ posting_date: day(n) }, 'day');
    assert.ok(/Dr \d/.test(group.fig([], 'day', by[1])));
  }
  return Number(process.hrtime.bigint() - began) / 1e6;
}
check('400 days: one date format a day (not days x days) and the draw in under 300 ms', () => {
  timed = true;
  const ms = Math.min(drawMs(400), drawMs(400), drawMs(400)); /* the best of three: a busy box must not fail it */
  console.log('      400 days: ' + dates + ' date formats, ' + ms.toFixed(0) + ' ms');
  assert.ok(dates <= 800, dates + ' date formats');
  assert.ok(ms < 300, ms.toFixed(0) + ' ms');
});
console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
