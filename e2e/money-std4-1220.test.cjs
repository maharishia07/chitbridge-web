'use strict';
// @type: unit
/**
 * money-std4-1220.test.cjs - the pay form's allocation reading (payAllocSums) and the Day-book group Dr/Cr (bkDvGroupDrCr) give the OLD figures after losing their bare compare and .reduce (money-std4-1220, M)
 *
 * OWNS      old against new on random cases (AUD, JPY, KWD, INR, odd cents, part payments, a row with no open figure, no currency, a fraction): the same used / n / open, the same Dr and Cr, null where the old said null ·
 *           the source pins: the counts and tests the guard flagged as screen sums carry a `sum-ok` reason (no baseline hides them) and the two functions hold no bare compare or reduce
 * CALLED BY ci.yml (the unit checks)
 * CARD      14-accounting/README
 * UNIT      public/app/cap-books.js · bank-preview.js · books-grant-drill.js · books-grant-filters.js · books-suspense-list.js · cap-books-waiting-cells.js · cap-books-tree.js · books-practice-band.js · cap-crm-assign.js · cap-crm-privacy-register.js
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.window = globalThis;
globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} };
globalThis.CBMoney = require(pub('engine/money.js'));
globalThis.CBLocale = { number: () => '1' };
globalThis.tx = (word) => word;
vm.runInThisContext(fs.readFileSync(pub('app/ui-field.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(pub('app/ui-money.js'), 'utf8'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
let seed = 20261221;
const rnd = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
const oddCents = () => rnd(900000) * 10 + 1 + rnd(9);

const src = fs.readFileSync(pub('app/cap-books.js'), 'utf8');
const cut = (name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
const box = { CBUiMoney: globalThis.CBUiMoney, BK: { dv: { r: {} } }, bkDvGroupOf: (day) => ({ key: day.slice(0, 7) }) };
vm.createContext(box);
vm.runInContext(cut('payAllocSums') + cut('bkDvGroupDrCr'), box);

/* the OLD readings, verbatim, as the oracle */
function oldAllocSums(list, currency) {
  const applied = [], stillOpen = [];
  list.forEach((alloc) => {
    if (!(alloc.amount_minor > 0)) return;
    applied.push(alloc.amount_minor);
    if (alloc.amount_minor < alloc.open_minor) stillOpen.push(CBUiMoney.wholeOp('diffWhole', alloc.open_minor, alloc.amount_minor, currency));
  });
  return { used: CBUiMoney.sumMinor(applied, currency), n: applied.length, open: CBUiMoney.sumMinor(stillOpen, currency) };
}
function oldGroupDrCr(byDay, currency) {
  return Object.keys(byDay).reduce((total, day) => { const one = byDay[day] || {}, dr = total && CBUiMoney.wholeOp('addWhole', total.dr, one.dr_minor || 0, currency), cr = total && CBUiMoney.wholeOp('addWhole', total.cr, one.cr_minor || 0, currency); return dr == null || cr == null ? null : { dr, cr }; }, { dr: 0, cr: 0 });
}

let cases = 0;
for (const currency of ['AUD', 'JPY', 'KWD', 'INR', undefined]) {
  for (let n = 0; n < 400; n++) {
    const list = [];
    for (let k = 0, count = 1 + rnd(6); k < count; k++) {
      const open = oddCents(), kind = rnd(6);
      const amount = kind === 0 ? 0 : kind === 1 ? open : kind === 2 ? open + 1 + rnd(50) : 1 + rnd(open);
      const row = { amount_minor: amount, open_minor: open };
      if (rnd(25) === 0) delete row.open_minor;
      if (rnd(40) === 0) row.amount_minor = amount + 0.5;
      list.push(row);
    }
    const now = box.payAllocSums(list, currency), was = oldAllocSums(list, currency);
    /* the used sum and the count are the old ones always; the open sum too whenever the used sum is a figure (when it is null the page says no left-to-pay line, open or not: payLeftPaint reads left == null first, and payAllocWords reads open only as true or false, null and 0 both false) */
    assert.strictEqual(now.used, was.used, JSON.stringify([currency, list])); assert.strictEqual(now.n, was.n);
    if (was.used !== null) assert.strictEqual(now.open, was.open, JSON.stringify([currency, list]));
    else assert.ok(!now.open, JSON.stringify([currency, list]));
    cases++;
  }
}
ok('payAllocSums gives the old used / n / open on ' + cases + ' random lists (AUD JPY KWD INR the same figures; no currency or a fraction leaves no sum; no open figure)');

cases = 0;
for (const currency of ['AUD', 'JPY', 'KWD', 'INR', undefined]) {
  for (let n = 0; n < 300; n++) {
    const byDay = {};
    for (let d = 1, days = 1 + rnd(9); d <= days; d++) {
      const one = { dr_minor: oddCents(), cr_minor: rnd(3) === 0 ? 0 : oddCents() };
      if (rnd(30) === 0) one.dr_minor = 2.5;
      byDay['2026-11-' + String(d).padStart(2, '0')] = rnd(20) === 0 ? null : one;
    }
    box.BK.dv.r.drcr_by_day = byDay;
    assert.strictEqual(JSON.stringify(box.bkDvGroupDrCr('month', '2026-11', currency)), JSON.stringify(oldGroupDrCr(byDay, currency)), JSON.stringify([currency, byDay]));
    cases++;
  }
}
box.BK.dv.r.drcr_by_day = null;
assert.strictEqual(box.bkDvGroupDrCr('month', '2026-11', 'AUD'), null);
ok('bkDvGroupDrCr gives the old Dr and Cr (null stays null) on ' + cases + ' random months, and null when the server sent none');

/* the source pins */
const read = (name) => fs.readFileSync(pub('app/' + name), 'utf8').split('\n');
const sumOk = (file, probe) => { const hit = read(file).filter((line) => line.includes(probe)); assert.ok(hit.length >= 1, file + ': ' + probe); assert.ok(hit.every((line) => /sum-ok: /.test(line)), file + ' needs its sum-ok reason: ' + probe); };
sumOk('bank-preview.js', 'Number.isSafeInteger(+minor)');
sumOk('books-grant-drill.js', 'Number(l.dr_minor) === Number(line.dr_minor)');
sumOk('books-grant-filters.js', 'minor % (step * Math.pow(10, dec))');
sumOk('books-suspense-list.js', 'answer.items_total - answer.parked.length');
sumOk('cap-books-waiting-cells.js', 'BK.waitN.total - left');
sumOk('cap-books-tree.js', 'total += band.ctrl.length');
sumOk('books-practice-band.js', 'a.health.sales_yoy_pct - b.health.sales_yoy_pct');
sumOk('cap-crm-assign.js', 'Number(reply.total) + (reply.walk_ins || []).length');
sumOk('cap-crm-privacy-register.js', 'PRIV_REQUESTS.total / PRIV_REQUESTS.limit');
sumOk('cap-books.js', 'waitCount.total - goneCount');
sumOk('cap-books.js', 'Math.min(BK_PAGE, total - held)');
sumOk('cap-books.js', 'Number(answer.total || 0) / BK_PB_LIMIT');
sumOk('cap-books.js', ': rows.reduce(');
assert.ok(!/alloc\.amount_minor < alloc\.open_minor/.test(src) && !/\.reduce\(function \(total, day\)/.test(src) && !/item\.groups\.reduce\(/.test(src));
ok('the flagged counts and tests carry a sum-ok reason; payAllocSums, bkDvGroupDrCr and the ledger-tree find hold no bare compare or reduce');
console.log(ran + ' ok');
