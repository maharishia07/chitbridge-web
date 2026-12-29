'use strict';
/**
 * risk-cash-rows.test.cjs - the Cash table of Risk & Compliance (public/app/risk-cash-rows.js): which days stand alone, which are joined, by hand.
 * CARD 21-compliance-attestation-and-trade/README
 */
const assert = require('assert');
const cashRows = require('../public/app/risk-cash-rows.js');

const item = (name, amount, kind) => ({ name: name, amount_minor: amount, kind: kind || 'due_in' });
/* the server's series: every day, with the balance after it */
function cashOf(opening, moves, days) {
  let balance = opening, inSum = 0, outSum = 0;
  const series = [];
  for (let at = 0; at < days; at++) {
    const date = '2027-01-' + String(at + 1).padStart(2, '0'), items = moves[at + 1] || [];
    const inMinor = items.filter((one) => /_in$/.test(one.kind)).reduce((sum, one) => sum + one.amount_minor, 0);
    const outMinor = items.filter((one) => !/_in$/.test(one.kind)).reduce((sum, one) => sum + one.amount_minor, 0);
    balance += inMinor - outMinor;
    inSum += inMinor;
    outSum += outMinor;
    series.push({ date: date, in_minor: inMinor, out_minor: outMinor, balance_minor: balance, items: items });
  }
  const lowest = series.reduce((low, day) => (day.balance_minor < low.balance_minor ? day : low), series[0]);
  return { days: days, opening_minor: opening, series: series, in_minor: inSum, out_minor: outSum, closing_minor: balance, lowest: lowest };
}
const say = { tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]), esc: (words) => String(words), money: (minor) => 'A$' + minor, date: (day) => day };

/* 5,500 in the bank; 30,000 out on the 5th; small receipts 8th to 11th; a large one on the 12th; small again 13th to 20th */
const moves = { 5: [item('Quartzline', 3000000, 'due_out')], 8: [item('a', 50000)], 9: [item('b', 40000)], 11: [item('c', 85400)], 12: [item('Coralstone', 4000000), item('d', 30000), item('e', 23100)], 13: [item('f', 200000)], 20: [item('g', 65500)] };
const cash = cashOf(550000, moves, 24);
const view = cashRows.table(cash);
assert.deepStrictEqual(view.rows.map((row) => [row.from.slice(8), row.to.slice(8), row.in_minor, row.out_minor, row.balance_minor]), [
  ['05', '05', 0, 3000000, -2450000], ['08', '11', 175400, 0, -2274600], ['12', '12', 4053100, 0, 1778500], ['13', '20', 265500, 0, 2044000]
]);
assert.deepStrictEqual(view.short, { from: '2027-01-05', to: '2027-01-11', open: false });
const painted = cashRows.html(cash, say);
/* the table says no sentence above itself: the page's large figure says what is short */
assert.ok(!painted.includes('Short from') && painted.includes('3 bills due') && painted.includes('Coralstone A$4000000 and 2 more'), painted);

/* no money moving: the opening line and the foot, nothing short */
const still = cashRows.table(cashOf(100, {}, 30));
assert.deepStrictEqual([still.rows.length, still.short, still.more], [0, null, false]);

/* below zero to the end of the view; an overdraft is still below zero */
const sunk = cashRows.table(cashOf(-500, { 3: [item('x', 100, 'due_out')] }, 30));
assert.deepStrictEqual(sunk.short, { from: '2027-01-01', to: '2027-01-30', open: true });

/* more than eight rows: eight, and it says there are more */
const busy = {};
for (let day = 1; day <= 20; day++) busy[day] = [item('out' + day, 10, 'due_out')];
const long = cashRows.table(cashOf(1000, busy, 30));
assert.deepStrictEqual([long.rows.length, long.more], [8, true]);
/* beyond 30 days: a row a week of the view; the day that crosses zero and the lowest day alone */
const wide = cashOf(1000, { 2: [item('a', 100)], 4: [item('b', 100)], 9: [item('p', 5000, 'due_out')], 10: [item('c', 200)], 12: [item('q', 300, 'due_out')], 16: [item('d', 9000)], 24: [item('e', 10)] }, 31);
wide.days = 60;
assert.deepStrictEqual(cashRows.table(wide).rows.map((row) => [row.from.slice(8), row.to.slice(8), row.in_minor, row.out_minor]), [
  ['02', '04', 200, 0], ['09', '09', 0, 5000], ['10', '10', 200, 0], ['12', '12', 0, 300], ['16', '16', 9000, 0], ['24', '24', 10, 0]
]);
const taxed = cashRows.html(Object.assign(cashOf(100, {}, 30), { gst: { short: 'BAS', later_due: ['2027-02-28'] } }), say);
assert.ok(taxed.includes('Not counted: BAS due 2027-02-28, sales not yet made'), taxed);
/* the tax row says where its figure stands; a return in no row is named */
const owing = cashRows.html(Object.assign(cashOf(100, { 26: [{ name: 'BAS', amount_minor: 40, kind: 'gst', overdue: false }] }, 30), { gst: { short: 'BAS', counted: true, payable_minor: 40, due_date: '2027-01-21' } }), say);
assert.ok(owing.includes('BAS to pay, estimated until closed') && !owing.includes('not counted'), owing);
const nothing = cashRows.html(Object.assign(cashOf(100, {}, 30), { gst: { short: 'BAS', counted: false, payable_minor: 0, due_date: '2027-01-21' } }), say);
assert.ok(nothing.includes('No BAS to pay in the books for the return due 2027-01-21'), nothing);
const unknown = cashRows.html(Object.assign(cashOf(100, {}, 30), { gst: { short: 'VAT', counted: false, payable_minor: 9, due_date: null, why: 'pick the period' } }), say);
assert.ok(unknown.includes('VAT to pay is not counted: pick the period'), unknown);
console.log('risk-cash-rows: 9 cases, 0 failed');
