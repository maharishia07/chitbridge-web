/* tests/w22-w23-tb-lines.test.cjs — W-22 + W-23 (walk 2 Dec, still on develop 3 Dec night; PM/area-queue-night-1203.md → laneWalkFix).
 * W-22: the Trial balance and the P&L said no currency ("Amounts in AUD" missing); the Bank band already has the one line (bank-band.js currencyLine).
 * W-23: the api marks a clearing ledger in credit on the TB row (`clearing_unmatched: true`, routes/books.js) and the web never drew it.
 * HAND: AUD → "All amounts in Australian dollars (AUD)" (the band's words) in the TB bar and the P&L range line; no currency → no line. Row 1520 with clearing_unmatched → the chip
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
vm.runInContext(fnText(books, 'bkAmountsIn') + fnText(books, 'bkStmtAmountText') + fnText(books, 'bkTbCompareCells') + fnText(books, 'bkTbRowHTML'), sb);

ok("W-22: the currency line is the Bank band's own words; none without a currency", () => {
  assert.ok(sb.CBBankBand && typeof sb.CBBankBand.currencyLine === 'function', 'bank-band exports currencyLine');
  assert.strictEqual(sb.bkAmountsIn('AUD'), sb.CBBankBand.currencyLine('AUD'));
  assert.ok(/\(AUD\)/.test(sb.bkAmountsIn('AUD')));
  assert.strictEqual(sb.bkAmountsIn(null), '');
});
ok('W-22: both statements say it inside their bars (no row of its own: the first data row stays where W19 wants it)', () => {
  assert.ok(/'<\/b>' \+ \(currency \? '<span class="sub" data-testid="amounts-in"[^']*>' \+ esc\(bkAmountsIn\(currency\)\)/.test(books), 'TB bar');
  assert.ok(/bkTbBarHTML\(asOf, ok, bkShownAsAt\(reply\), currency\)/.test(books), 'TB passes its currency');
  assert.ok(/var range = bkPlRangeHTML\(reply, period, comparison, custom\) \+ \(currency \? ' · ' \+ bkAmountsIn\(currency\) : ''\)/.test(books), 'P&L range line');
});
ok('W-23: a clearing ledger in credit says "not yet matched to sales"; another row says nothing', () => {
  const reply = { fy_from: '2026-07-01' };
  const flagged = sb.bkTbRowHTML({ code: '1520', name: 'Card clearing', cr_minor: 10000, clearing_unmatched: true }, reply, null, 'AUD', '2026-12-03');
  assert.ok(/data-testid="tb-unmatched-1520"/.test(flagged) && /not yet matched to sales/.test(flagged), flagged);
  const plain = sb.bkTbRowHTML({ code: '1400', name: 'Bank', dr_minor: 10000 }, reply, null, 'AUD', '2026-12-03');
  assert.ok(!/tb-unmatched/.test(plain), plain);
});
console.log(n + ' passed');
