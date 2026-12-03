/* tests/w22-w23-tb-lines.test.cjs — W-22 + W-23 (walk 2 Dec, still on develop 3 Dec night; PM/area-queue-night-1203.md → laneWalkFix).
 * W-22: the Trial balance and the P&L said no currency ("Amounts in AUD" missing); the Bank band already has the one line (bank-band.js currencyLine).
 * W-23: the api marks a clearing ledger in credit on the TB row (`clearing_unmatched: true`, routes/books.js) and the web never drew it.
 * HAND: AUD → "All amounts in Australian dollars (AUD)" (the band's words) over both statements; no currency → no line. Row 1520 with clearing_unmatched → the chip
 *       "not yet matched to sales"; row 1400 without it → no chip.
 * GUARD: drop bkAmountsIn from bkTB/bkPL or the chip from bkTbRowHTML and this goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
function fnText(src, name) {
  const at = src.indexOf('\nfunction ' + name + '(');
  assert.ok(at >= 0, name);
  const next = src.indexOf('\nfunction ', at + 10), doc = src.lastIndexOf('\n/**', next);
  return src.slice(at, doc > at ? doc : next);
}
const books = read('app/cap-books.js');
const sb = { esc: (s) => String(s).replace(/</g, '&lt;'), tx: (s) => s, txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]), window: {} };
vm.createContext(sb);
const band = {};
vm.runInNewContext(read('app/bank-band.js'), Object.assign(band, { window: band, document: null, tx: (s) => s }));
sb.window.CBBankBand = band.CBBankBand;
sb.CBBankBand = band.CBBankBand;
sb.bkDrillLink = (code, name) => '<a>' + name + '</a>';
sb.bkMoney = (minor) => String(minor / 100);
sb.bkFyFrom = () => '2026-07-01';
vm.runInContext(fnText(books, 'bkAmountsIn') + fnText(books, 'bkTbRowHTML'), sb);

ok('W-22: the currency line is the Bank band\'s own words; none without a currency', () => {
  assert.ok(sb.CBBankBand && typeof sb.CBBankBand.currencyLine === 'function', 'bank-band exports currencyLine');
  const line = sb.bkAmountsIn('AUD');
  assert.ok(line.indexOf(sb.CBBankBand.currencyLine('AUD')) > 0 && /\(AUD\)/.test(line), line);
  assert.strictEqual(sb.bkAmountsIn(null), '');
});
ok('W-22: both statements draw it (the TB under its bar, the P&L over its table)', () => {
  assert.ok(/bkTbBarHTML\(asOf, ok, bkShownAsAt\(reply\)\) \+ bkAmountsIn\(currency\)/.test(books), 'TB');
  assert.ok(/bkAmountsIn\(currency\) \+ '<div class="bk-scroll"><table class="bk-st" data-testid="pl-table">'/.test(books), 'P&L');
});
ok('W-23: a clearing ledger in credit says "not yet matched to sales"; another row says nothing', () => {
  const reply = { fy_from: '2026-07-01' };
  const flagged = sb.bkTbRowHTML({ code: '1520', name: 'Card clearing', cr_minor: 10000, clearing_unmatched: true }, reply, null, 'AUD', '2026-12-03');
  assert.ok(/data-testid="tb-unmatched-1520"/.test(flagged) && /not yet matched to sales/.test(flagged), flagged);
  const plain = sb.bkTbRowHTML({ code: '1400', name: 'Bank', dr_minor: 10000 }, reply, null, 'AUD', '2026-12-03');
  assert.ok(!/tb-unmatched/.test(plain), plain);
});
console.log(n + ' passed');
