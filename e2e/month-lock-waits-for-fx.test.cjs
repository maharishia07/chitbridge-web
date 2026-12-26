'use strict';
// @type: unit
/**
 * month-lock-waits-for-fx.test.cjs - no browser, no api: the Month lock rows wait for the foreign-balances script, and say so when it never comes.
 *
 * OWNS      the proof for bkLockWaitsForFx (cap-books-lock.js): script not yet there = no rows and a repaint when it arrives (the 3-second case of walk-fx F5); script there = paints at once and draws the line;
 *           script failed = a sentence, never a silent gap; a page with no late loader paints as before.
 * CALLED BY ci.yml (the unit checks) · by hand: node e2e/month-lock-waits-for-fx.test.cjs
 * CARD      16-finance/cb-accounts
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-lock.js'), 'utf8');
const from = src.indexOf('function bkLockWaitsForFx'), to = src.indexOf('\n}\n', from);
assert.ok(from > 0 && to > from, 'bkLockWaitsForFx not found');
assert.ok(/if \(!el \|\| bkLockWaitsForFx\(el\)\) return;/.test(src), 'bkLockRowsPaint asks it before it draws a row');

function page(late) {
  const box = { tx: (s) => s, painted: 0, lines: 0, arrive: null };
  box.bkLockRowsPaint = () => box.painted++;
  if (late) box.CBLate = { ready: () => ({ then: (done) => { box.arrive = done; } }) };
  vm.createContext(box);
  vm.runInContext(src.slice(from, to + 3), box);
  return box;
}
const rows = () => ({ textContent: '', isConnected: true });
const script = (box) => { box.fxLockLine = () => box.lines++; };

let box = page(true), el = rows();
assert.strictEqual(box.bkLockWaitsForFx(el), true);
assert.deepStrictEqual([el.textContent, box.painted], ['Reading…', 0]);
script(box);
box.arrive();
assert.strictEqual(box.painted, 1);
console.log('ok  the script comes late: no row before it, then the rows are painted');

box = page(true);
script(box);
assert.deepStrictEqual([box.bkLockWaitsForFx(rows()), box.lines], [false, 1]);
console.log('ok  the script is there: the line is drawn and the rows paint at once');

box = page(true);
el = rows();
box.bkLockWaitsForFx(el);
box.arrive();
assert.ok(/did not load/.test(el.textContent) && box.painted === 0);
console.log('ok  the script failed: a sentence, no rows to lock');

assert.strictEqual(page(false).bkLockWaitsForFx(rows()), false);
console.log('ok  a page with no late loader paints as before');
