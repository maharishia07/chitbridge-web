/* tests/nw14-opening-saved-day.test.cjs — NW-14 (night walk 3 Dec 2026, NIGHT-02 AU, Opening balances): saved at about 03:30 Sydney time on 4 Dec, the saved view said
 * "Typed · JV/2026-27/000001 · NIGHT-02 Cafe Pty Ltd (TEST) · 03 Dec 2026" (the UTC day the timestamp starts with) while the Day book said "recorded 04 Dec".
 * ONE RULE: a moment is written as the SHOP's day (CBShopTime.today, the shop's zone), the one place a stored day is made (shop-time.js).
 * HAND: 2026-12-03T16:30:00Z in Australia/Sydney (UTC+11 in December) = 4 Dec 2026, 03:30 → "2026-12-04"; in Asia/Kolkata the same moment = 3 Dec 22:00 → "2026-12-03".
 * GUARD: put String(entry.at).slice(0, 10) back and the Sydney case reads 3 Dec: red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const saved = read('app/cap-opening-saved.js');
const at = saved.indexOf('\nfunction obSavedDay(');
assert.ok(at >= 0, 'obSavedDay is in cap-opening-saved.js');
const fnSrc = saved.slice(at, saved.indexOf('\nfunction ', at + 10));
function dayIn(zone, moment) {
  const sb = { CB_SHOP_TZ: zone, Intl, Date, console };
  sb.window = sb;
  sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(read('app/shop-time.js'), sb);
  vm.runInContext(fnSrc, sb);
  return sb.obSavedDay(moment);
}
const MOMENT = '2026-12-03T16:30:00.000Z';
ok('Sydney: saved 03:30 on 4 Dec reads 4 Dec, never the UTC 3 Dec', () => assert.strictEqual(dayIn('Australia/Sydney', MOMENT), '2026-12-04'));
ok('the other direction: in Kolkata the same moment is still 3 Dec', () => assert.strictEqual(dayIn('Asia/Kolkata', MOMENT), '2026-12-03'));
ok('the saved view reads obSavedDay, never the timestamp\'s first ten characters', () => {
  assert.ok(/\(entry\.at \? ' · ' \+ esc\(obSavedDay\(entry\.at\)\) : ''\)/.test(saved));
  assert.ok(!/bkDate\(String\(entry\.at\)\.slice\(0, 10\)\)/.test(saved));
});
console.log(n + ' passed');
