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
const ctx = { esc: (x) => String(x), tx: (x) => String(x), ovMoney: money, bkMoney: money, fpColsKey: () => '', PAYABLES_TAB: { state: 'ready', total: 125000, heldMinor: 40000, books: 0, cur: 'INR' } };
vm.createContext(ctx);
vm.runInContext(require('../tests/said-kit.cjs').SAID, ctx);
vm.runInContext(slice(read('app/cap-books-overview.js'), 'ovAmountSaid') + '\n' + slice(read('app/cap-books-overview.js'), 'ovHeldNote') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpHead') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpTotalWords') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpKeepTotals') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpKeepBooks') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpUnnamedOwed') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpUnnamedWords') + '\n' + slice(read('app/cap-finance-pay.js'), 'fpEmptyWords') + '\n' + slice(read('app/cap-books.js'), 'bkDuesNetNone') + '\n' + slice(read('app/cap-books.js'), 'bkDuesNetParts'), ctx);

ok('Overview To pay says what it includes: 400.00 held in dispute', ctx.ovHeldNote({ minor: 165000, held_minor: 40000, held_bills: 1 }) === 'includes 400.00 held in dispute');
ok('no held bills: no note (nothing to explain)', ctx.ovHeldNote({ minor: 165000, held_minor: 0, held_bills: 0 }) === '' && ctx.ovHeldNote({ minor: 165000 }) === '' && ctx.ovHeldNote(null) === '');
const chips = ctx.fpHead().chips.map((chip) => chip.tid + ':' + chip.text);
ok('Payables head: To pay 1250.00 and the held line 400.00 beside it', chips.join('|') === 'fp-total:To pay 1250.00|fp-held:Held in dispute, not in To pay 400.00', chips.join('|'));
ctx.PAYABLES_TAB.heldMinor = 0;
ok('Payables head: no held bills, no held chip', ctx.fpHead().chips.map((chip) => chip.tid).join() === 'fp-total');
ctx.fpKeepTotals({ payables: { total_minor: 125000, held_minor: 40000, held_bills: 1 }, total_minor: 0 });
ok('the head keeps the server held line as it came (no arithmetic on the page)', ctx.PAYABLES_TAB.heldMinor === 40000 && ctx.PAYABLES_TAB.total === 125000);
ctx.fpKeepTotals({ payables: { total_minor: 125000 }, total_minor: 0 });
ok('an older api without the key reads as no held line, never NaN', ctx.PAYABLES_TAB.heldMinor === 0);
/* 16 Dec 2026: what the old books did not name a supplier for (api tb_control.supplier.unnamed_minor, signed: a credit is negative). Made-up numbers: 1,000.00 owed unnamed, 250.00 named in the list */
ctx.fpKeepTotals({ payables: { total_minor: 25000 }, total_minor: 0, tb_control: { supplier: { unnamed_minor: -100000 } } });
ok('unnamed supplier balance 1000.00 is read from the server figure, as an amount owed', ctx.PAYABLES_TAB.unnamed === 100000);
ctx.PAYABLES_TAB.heldMinor = 0; ctx.PAYABLES_TAB.books = 0;
ok('Payables head: To pay named suppliers 250.00 and the unnamed line 1000.00 beside it', ctx.fpHead().chips.map((chip) => chip.tid + ':' + chip.text).join('|') === 'fp-total:To pay named suppliers 250.00|fp-unnamed:1000.00 owed to suppliers not named in your old books', ctx.fpHead().chips.map((chip) => chip.text).join('|'));
ctx.PAYABLES_TAB.total = 0;
ok('walk 16 Dec row 33: only unnamed owed: no "To pay 0.00" chip, the unnamed line alone', ctx.fpHead().chips.map((chip) => chip.tid).join() === 'fp-unnamed', ctx.fpHead().chips.map((chip) => chip.text).join('|'));
ok('an empty list with only unnamed owed says so, never "You owe no supplier"', ctx.fpEmptyWords().title === 'No supplier is named' && /1000\.00 owed to suppliers not named/.test(ctx.fpEmptyWords().sub));
ctx.fpKeepTotals({ payables: { total_minor: 0 }, total_minor: 0, tb_control: { supplier: { unnamed_minor: 50000 } } });
ok('a debit (an advance) or an older api without the key is no owed line', ctx.PAYABLES_TAB.unnamed === 0);

/* A0-16 (20 Dec 2026): the xero2 shop. Server heads: pay 23,687,938 (50 owing) · adv 6,095,183 (16 paid ahead), net total_minor -17,592,755 (= 23,687,938 - 6,095,183). The chip says them, nothing is added on the page. */
const heads = { rcv: { count: 0, total_minor: 0 }, cadv: { count: 0, total_minor: 0 }, adv: { count: 16, total_minor: 6095183 }, pay: { count: 50, total_minor: -23687938 } };
ctx.PAYABLES_TAB.heldMinor = 0; ctx.PAYABLES_TAB.unnamed = 0; ctx.PAYABLES_TAB.total = 23687938; ctx.PAYABLES_TAB.cur = 'AUD';
ctx.fpKeepTotals({ payables: { total_minor: 23687938 }, total_minor: -17592755, side_groups: heads });
ok('A0-16 paid ahead: the head says To pay 23687938 gross, then paid ahead 6095183 and net 17592755, all the server figures', ctx.fpHead().chips.map((chip) => chip.tid + ':' + chip.text).join('|') === 'fp-total:To pay 236879.38|fp-net:Paid ahead 60951.83 · you owe 175927.55', ctx.fpHead().chips.map((chip) => chip.text).join('|'));
ok('A0-16 hand check: To pay less paid ahead is the net (23687938 - 6095183 = 17592755), the three come from the server', 23687938 - 6095183 === 17592755 && ctx.PAYABLES_TAB.net.net === 17592755);
ctx.fpKeepTotals({ payables: { total_minor: 23687938 }, total_minor: -23687938, side_groups: Object.assign({}, heads, { adv: { count: 0, total_minor: 0 } }) });
ok('A0-16 nobody paid ahead: no net chip', !ctx.fpHead().chips.some((chip) => chip.tid === 'fp-net'));
ctx.fpKeepTotals({ payables: { total_minor: 23687938 }, total_minor: -17592755, side_groups: { adv: heads.adv, pay: heads.pay } });
ok('A0-16 an older api (no cadv key) shows no net chip', !ctx.fpHead().chips.some((chip) => chip.tid === 'fp-net'));
ctx.fpKeepTotals({ payables: { total_minor: 23687938 }, total_minor: -17592755, side_groups: null });
ok('A0-16 a seat the heads are hidden from (null) shows no net chip', !ctx.fpHead().chips.some((chip) => chip.tid === 'fp-net'));
ctx.bkDuesWords = (side, minor) => 'credit ' + money(minor);
ctx.fpKeepTotals({ payables: { total_minor: 0 }, total_minor: 600000, side_groups: heads });
ok('A0-16 a net supplier credit (positive): the existing credit chip speaks, no net chip', !ctx.fpHead().chips.some((chip) => chip.tid === 'fp-net'));
ctx.fpKeepTotals({ payables: { total_minor: 23687938 }, total_minor: -18592755, side_groups: heads, tb_control: { supplier: { unnamed_minor: -1000000 } } });
ok('A0-16 unnamed owed beside: the net is still the server figure, read apart from the unnamed line (never added)', ctx.PAYABLES_TAB.net.net === 18592755 && ctx.PAYABLES_TAB.unnamed === 1000000);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
