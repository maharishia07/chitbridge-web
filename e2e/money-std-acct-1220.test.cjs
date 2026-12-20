'use strict';
// @type: unit
/**
 * money-std-acct-1220.test.cjs - the four accounting screen sums (Day-book gist, opening grid rows, books tree balances, GST reverse-charge still) go through CBUiMoney with the answer's own currency, and no figure moves (money-std-acct-1220, web)
 *
 * OWNS      that dayBookGist (day-book-kind.js) gives the old merged amt/cr on whole single-currency lines (AUD JPY KWD INR, odd cents, random cases) and null, never a number, on a line with no currency or two currencies ·
 *           that the opening grid row sum, the tree's dr - cr and peGstRcmStill give the old figures with the answer's currency, and null or nothing without it (the source pins)
 * CALLED BY ci.yml (the unit checks)
 * CARD      14-accounting/README
 * UNIT      public/app/day-book-kind.js · cap-opening.js · cap-books-tree.js · cap-period.js
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.window = globalThis;
globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} };
globalThis.CBMoney = require(pub('engine/money.js'));
globalThis.CBLocale = { number: () => '1' };
globalThis.tx = (word) => word;
globalThis.txf = (word) => word;
vm.runInThisContext(fs.readFileSync(pub('app/ui-field.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(pub('app/ui-money.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(pub('app/day-book-kind.js'), 'utf8'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
let seed = 20261220;
const rnd = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
const oddCents = () => rnd(900000) * 10 + 1 + rnd(9); /* ends in 1-9: never a round figure */

/* the OLD gist, kept verbatim as the oracle */
function oldGist(entry, taxName) {
  const merged = {}, order = [];
  ((entry && entry.lines) || []).forEach((item) => {
    const gst = /^22(0\d|1[0-2])$/.test(String(item.code)), key = gst ? 'tax' : String(item.code);
    if (!merged[key]) { merged[key] = { name: gst ? taxName || 'Tax' : item.name, amt: 0, cr: 0 }; order.push(key); }
    merged[key].amt += Number(item.dr_minor || 0) + Number(item.cr_minor || 0);
    merged[key].cr += Number(item.cr_minor || 0) - Number(item.dr_minor || 0);
  });
  const all = order.map((key) => merged[key]);
  return all.filter((p) => p.cr > 0).concat(all.filter((p) => p.cr <= 0));
}
const strip = (list) => list.map((p) => ({ name: p.name, amt: p.amt, cr: p.cr }));
const codes = [['1200', 'Debtors'], ['4000', 'Sales'], ['2200', 'GST'], ['2205', 'GST'], ['1000', 'Bank'], ['5000', 'Cost']];
let cases = 0;
for (const currency of ['AUD', 'JPY', 'KWD', 'INR']) {
  for (let n = 0; n < 300; n++) {
    const lines = [];
    for (let k = 0, count = 1 + rnd(7); k < count; k++) {
      const [code, name] = codes[rnd(codes.length)], debit = rnd(2) === 0;
      lines.push({ code, name, currency, dr_minor: debit ? oddCents() : 0, cr_minor: debit ? 0 : oddCents() });
    }
    assert.deepStrictEqual(strip(dayBookGist({ lines }, 'GST')), oldGist({ lines }, 'GST'), currency + ' ' + JSON.stringify(lines));
    cases++;
  }
}
ok('dayBookGist: ' + cases + ' random entries (odd cents, AUD JPY KWD INR) give the old merged amt/cr and order');

const noCur = [{ code: '4000', name: 'Sales', dr_minor: 0, cr_minor: 100 }, { code: '1200', name: 'Debtors', currency: 'AUD', dr_minor: 100, cr_minor: 0 }];
const gotNo = dayBookGist({ lines: noCur }, 'GST');
assert.strictEqual(gotNo.find((p) => p.name === 'Sales').amt, null);
assert.strictEqual(gotNo.find((p) => p.name === 'Debtors').amt, 100);
const mixed = [{ code: '1200', name: 'Debtors', currency: 'AUD', dr_minor: 100 }, { code: '1200', name: 'Debtors', currency: 'USD', dr_minor: 50 }];
assert.strictEqual(dayBookGist({ lines: mixed })[0].amt, null);
assert.strictEqual(dayBookGist({ lines: [{ code: '1200', name: 'D', currency: 'AUD', dr_minor: 1.5 }] })[0].amt, null);
ok('dayBookGist: a line with no currency, two currencies in one ledger or a fraction leaves no figure (CUR-1 D0), the other ledgers still add');

/* the opening grid sum and the tree difference: the old expression against the new, on whole figures */
for (const currency of ['AUD', 'JPY', 'KWD', 'INR']) {
  for (let n = 0; n < 200; n++) {
    const a = oddCents(), b = oddCents(), c = rnd(3) ? oddCents() : 0;
    assert.strictEqual(CBUiMoney.wholeOp('addWhole', a || 0, b, currency), (a || 0) + b);
    assert.strictEqual(CBUiMoney.wholeOp('diffWhole', a || 0, c || 0, currency), Number(a || 0) - Number(c || 0));
  }
}
assert.strictEqual(CBUiMoney.wholeOp('addWhole', 0, 100, undefined), null);
ok('opening row sum and tree dr - cr: the old plain figure with a currency, no figure without one');

const periodSrc = fs.readFileSync(pub('app/cap-period.js'), 'utf8');
const start = periodSrc.indexOf('function peGstRcmStill(answer)');
const body = periodSrc.slice(start, periodSrc.indexOf('\n}\n', start) + 3);
const peGstStillMinor = (answer) => answer.still_to_pay_minor || answer.payable_minor || {};
const peGstHeadsOf = () => ['cgst', 'sgst', 'igst'];
const rcmStill = vm.runInThisContext('(function (peGstStillMinor, peGstHeadsOf) { ' + body + ' return peGstRcmStill; })')(peGstStillMinor, peGstHeadsOf);
const oldRcm = (answer) => {
  const owed = answer.rcm_minor || {}, still = {};
  if (typeof answer.still_to_pay_total_minor !== 'number') return owed;
  const forward = peGstStillMinor(answer);
  let left = answer.still_to_pay_total_minor - peGstHeadsOf(answer).reduce((sum, item) => sum + (forward[item + '_minor'] || 0), 0);
  Object.keys(owed).forEach((item) => { still[item] = Math.max(0, Math.min(owed[item] || 0, left)); left -= still[item]; });
  return still;
};
for (const currency of ['AUD', 'JPY', 'KWD', 'INR']) {
  for (let n = 0; n < 200; n++) {
    const forward = { cgst_minor: oddCents(), sgst_minor: oddCents(), igst_minor: rnd(2) ? oddCents() : 0 };
    const owed = { cgst: oddCents(), sgst: oddCents() };
    const answer = { currency, still_to_pay_minor: forward, rcm_minor: owed, still_to_pay_total_minor: forward.cgst_minor + forward.sgst_minor + forward.igst_minor + rnd(3) * oddCents() };
    assert.deepStrictEqual(rcmStill(answer), oldRcm(answer), JSON.stringify(answer));
  }
}
assert.deepStrictEqual(rcmStill({ still_to_pay_minor: { cgst_minor: 5 }, rcm_minor: { cgst: 9 }, still_to_pay_total_minor: 20 }), { cgst: 0 });
ok('peGstRcmStill: 800 random answers give the old per-head figures; an answer with no currency hands out 0 per head, never the shop\'s');

const read = (rel) => fs.readFileSync(pub('app/' + rel), 'utf8');
assert.ok(/CBUiMoney\.wholeOp\('addWhole', row\.dr \|\| 0, line\.dr_minor, OPENING\.saved\.currency\)/.test(read('cap-opening.js')) && !/\(row\.dr \|\| 0\) \+ line/.test(read('cap-opening.js')));
assert.ok(/CBUiMoney\.wholeOp\('diffWhole', x\.dr_minor \|\| 0, x\.cr_minor \|\| 0, reply\.currency\)/.test(read('cap-books-tree.js')) && !/Number\(x\.dr_minor \|\| 0\) - /.test(read('cap-books-tree.js')));
assert.ok(/CBUiMoney\.sumMinor\(/.test(periodSrc) && !/still_to_pay_total_minor - peGstHeadsOf/.test(periodSrc));
assert.ok(/CBUiMoney\.sumMinor/.test(read('day-book-kind.js')) && !/\.amt \+= /.test(read('day-book-kind.js')));
ok('the four files read their sums through CBUiMoney with the answer\'s own currency (source pins)');
console.log(ran + ' ok');
