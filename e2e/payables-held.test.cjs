/**
 * e2e/payables-held.test.cjs - drift 8 (28 Nov 2026): the held (disputed) supplier bills the Payables total leaves out and the Overview's To pay counts are SAID on both screens,
 * from the server's one held reader (api books-payables.heldFrom): payables.held_minor on Payables, to_pay.held_minor on the Overview. The page adds nothing and works out nothing.
 * Hand case (api tests/one-figure-payables-held.test.cjs): Payables To pay 1,250.00 + Held 400.00 = Overview To pay 1,650.00 "includes 400.00 held in dispute".
 * Run: node e2e/payables-held.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
const slice = (src, name) => {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('no function ' + name);
  const open = src.indexOf('{', start);
  let depth = 0, end = open;
  for (let i = open; i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && --depth === 0) { end = i + 1; break; } }
  return src.slice(start, end);
};
let pass = 0, fail = 0;
const ok = (name, cond, why) => { if (cond) { pass++; console.log('   ok   ' + name); } else { fail++; console.log('   FAIL ' + name + (why ? '\n          ' + why : '')); } };
const money = (minor) => (Number(minor) / 100).toFixed(2);
const ctx = { esc: (x) => String(x), tx: (x) => String(x), ovMoney: money, bkMoney: money, fpColsKey: () => '', FP: { state: 'ready', total: 125000, heldMinor: 40000, books: 0, cur: 'INR' } };
vm.createContext(ctx);
vm.runInContext(slice(read('app/cap-books-overview.js'), 'ovHeldNote') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpHead') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpKeepTotals'), ctx);

ok('Overview To pay says what it includes: 400.00 held in dispute', ctx.ovHeldNote({ minor: 165000, held_minor: 40000, held_bills: 1 }) === 'includes 400.00 held in dispute');
ok('no held bills: no note (nothing to explain)', ctx.ovHeldNote({ minor: 165000, held_minor: 0, held_bills: 0 }) === '' && ctx.ovHeldNote({ minor: 165000 }) === '' && ctx.ovHeldNote(null) === '');
const chips = ctx.fpHead().chips.map((chip) => chip.tid + ':' + chip.text);
ok('Payables head: To pay 1250.00 and the held line 400.00 beside it', chips.join('|') === 'fp-total:To pay 1250.00|fp-held:Held in dispute, not in To pay 400.00', chips.join('|'));
ctx.FP.heldMinor = 0;
ok('Payables head: no held bills, no held chip', ctx.fpHead().chips.map((chip) => chip.tid).join() === 'fp-total');
ctx.fpKeepTotals({ payables: { total_minor: 125000, held_minor: 40000, held_bills: 1 }, total_minor: 0 });
ok('the head keeps the server held line as it came (no arithmetic on the page)', ctx.FP.heldMinor === 40000 && ctx.FP.total === 125000);
ctx.fpKeepTotals({ payables: { total_minor: 125000 }, total_minor: 0 });
ok('an older api without the key reads as no held line, never NaN', ctx.FP.heldMinor === 0);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
