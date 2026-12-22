/**
 * e2e/pay-rate-currency.test.cjs - a pay rate is never shown without its currency (PPL-53, money standard, payroll audit 22 Dec 2026).
 * CARD 17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * Loads the real public/app/cap-pay-details.js in a vm with stand-ins and asserts: no currency known gives a dash, never the minor-unit number as if it were major;
 * the api rate_currency wins over the shop currency; the shop currency is the fallback. Fails on the code before the fix (it painted the minor number).
 *   node e2e/pay-rate-currency.test.cjs   (CI only)
 */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-pay-details.js'), 'utf8');
function load(shopCurrency) {
  const root = {
    document: {}, CBEmployees: { inPlace: {} }, tx: (t) => t, esc: (t) => String(t),
    shopReg: () => (shopCurrency ? { currency: shopCurrency } : null), CBAvatar: { shopCountry: () => (shopCurrency ? 'AU' : '') },
    CBMoney: { toMajor: (minor) => minor / 100 }, fmtMoney: (major, cur) => cur + ' ' + major.toFixed(2)
  };
  root.window = root;
  vm.runInNewContext(src, root, { filename: 'cap-pay-details.js' });
  return root.CBPayDetails;
}
const none = load('');
assert.strictEqual(none.rateWords(10000000, 'salary', none.rateCurrency({})), '—', 'no currency must show a dash');
assert.ok(!/10000000|100000/.test(none.rateWords(10000000, 'salary', undefined)), 'the minor-unit number must never be painted');
const shop = load('AUD');
assert.match(shop.rateWords(8500000, 'salary', shop.rateCurrency({})), /^AUD 85000\.00 a year$/, 'the shop currency is the fallback');
assert.strictEqual(shop.rateCurrency({ rate_currency: 'NZD' }), 'NZD', 'the api rate_currency wins');
assert.match(shop.rateWords(8500000, 'salary', shop.rateCurrency({ rate_currency: 'NZD' })), /^NZD 85000\.00/);
console.log('pay-rate-currency: ok');
