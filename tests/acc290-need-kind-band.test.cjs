/**
 * tests/acc290-need-kind-band.test.cjs — ACC-290 (B), 29 Nov: the BAS shows the api's `needs_answer` (0% sales with no tax kind) as a warning row with the server's count and total, and a button to the catalogue.
 * Hand case: 3 lines, A$5,600.00 (560000 minor) -> the row says 3 and A$5,600.00; nothing waiting (field absent, or count 0) -> no row. The figures are the server's: nothing is added up here.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-period-year.js'), 'utf8');
const at = text.indexOf('function peReturnNeedBand'), open = text.indexOf('{', at); let depth = 0, i = open;
for (; i < text.length; i++) { if (text[i] === '{') depth++; else if (text[i] === '}' && --depth === 0) break; }
const ctx = { esc: (x) => String(x), tx: (x) => x, txf: (x, v) => x.replace(/\{(\w+)\}/g, (m, k) => v[k]), peMoney: (m) => 'A$' + (m / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }) };
vm.createContext(ctx); vm.runInContext(text.slice(at, i + 1), ctx);
const band = vm.runInContext('peReturnNeedBand', ctx);
const html = band({ currency: 'AUD', needs_answer: { count: 3, total_minor: 560000, currency: 'AUD', ask: 'Is it GST-free or input taxed?' } });
assert.ok(html.includes('3 sales at 0% name no tax kind: A$5,600.00'), html);
assert.ok(html.includes('data-testid="pr-need-kind"') && html.includes('data-cbsid="BKS016-B14"') && html.includes('peReturnNeedSee()'));
assert.ok(band({ needs_answer: { count: 1, total_minor: 100, ask: '' }, currency: 'AUD' }).includes('1 sale at 0% names no tax kind'));
assert.strictEqual(band({ currency: 'AUD' }), '', 'nothing waiting: no row');
assert.strictEqual(band({ needs_answer: { count: 0, total_minor: 0 } }), '');
/* ACC-662: the page names no place for the amount. After the count and the sum comes the pack's own `why`, then `ask` (words copied from api lib/reg-au.js, reg-ae.js, reg-nz.js); no country test in the page. */
const PACK = [
  ['AU Simpler', { simpler: true }, 'AUD', 'A sale at 0% that names no kind stays on Sales (4000), so BAS G3 does not count it. We never assume GST-free: it is a list in the law, not a default.', 'Is this sale taxable, GST-free or input-taxed?'],
  ['AU Full', { simpler: false }, 'AUD', 'A sale at 0% that names no kind stays on Sales (4000), so BAS G3 does not count it. We never assume GST-free: it is a list in the law, not a default.', 'Is this sale taxable, GST-free or input-taxed?'],
  ['AE', {}, 'AED', 'A sale at 0% that names no kind waits on its own ledger (4040), so VAT201 Box 1 does not count it as standard-rated and boxes 4 and 5 do not count it until the kind is said. We never assume zero-rated: it is a list in the law, not a default.', 'Is this sale standard-rated, zero-rated or exempt?'],
  ['NZ', {}, 'NZD', 'A sale at 0% that names no kind waits on its own ledger (4040), so GST101A Box 5 and Box 6 do not count it until the kind is said. We never assume zero-rated or exempt: it is a list in the law, not a default.', 'Is this sale taxable, zero-rated or exempt?']
];
for (const [name, asked, currency, why, ask] of PACK) {
  const out = band({ currency, asked, needs_answer: { count: 2, total_minor: 3000, currency, why, ask } });
  assert.ok(out.includes('2 sales at 0% name no tax kind: A$30.00. ' + why + ' ' + ask + ' <button'), name + ': ' + out);
  assert.ok(!out.includes('box of this return'), name + ': the page claims no place for the amount');
}
assert.ok(/peReturnNeedBand\(returnAnswer\)/.test(fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-period.js'), 'utf8')), 'the return page calls it'); /* the call is in cap-period.js; the pin read the definition's own parameter before the readability renames */
console.log('acc290-need-kind-band: ok');
