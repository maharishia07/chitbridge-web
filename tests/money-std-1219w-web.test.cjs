/* tests/money-std-1219w-web.test.cjs: the web mechanical-left money sites (lane money-std-1219w): the actions queue's reach words add each currency through CBMoney.addMinor
 * (a row with no currency or a fractional figure is not summed, never thrown), the cheques search text reads the plain-text helper, the CRM money word drops its sign with Math.abs,
 * the bank demo's line count is a count. CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const money = require('../public/engine/money.js');
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('  ok  ' + name); };

const viewSrc = read('books-actions-view.js');
const sandbox = { CBMoney: money, CBBooksActing: { headers: () => ({}), figure: (minor, code) => code + ':' + minor } };
const slice = (from) => viewSrc.slice(viewSrc.indexOf(from), viewSrc.indexOf('\n  }\n', viewSrc.indexOf(from)) + 5);
const ctx = { root: sandbox, words: (s) => s, esc: (s) => s, storeName: () => 'S' };
vm.createContext(ctx);
vm.runInContext(slice('function addReach(') + slice('function reachWords('), ctx);
const reach = (rows) => vm.runInContext('reachWords', ctx)(rows);

t('two currencies are totalled apart: INR 100.00 + 50.00 and AED 7.00', () => {
  const said = reach([{ total_minor: 10000, currency: 'INR' }, { total_minor: 5000, currency: 'INR' }, { total_minor: 700, currency: 'AED' }]);
  assert.ok(said.includes('INR:15000') && said.includes('AED:700'), said);
});
t('a row with NO currency is not comparable: left out of every sum, never read as the shop currency, never thrown', () => {
  const said = reach([{ total_minor: 10000, currency: 'INR' }, { total_minor: 999, currency: null }, { total_minor: 888 }]);
  assert.ok(said.includes('INR:10000') && !said.includes('999') && !said.includes('1887') && !said.includes('undefined'), said);
});
t('a fractional or unreadable figure is not summed and does not throw; the rest still adds', () => {
  const said = reach([{ total_minor: 100, currency: 'INR' }, { total_minor: 10.5, currency: 'INR' }, { total_minor: 'x', currency: 'INR' }, { total_minor: 50, currency: 'INR' }]);
  assert.ok(said.includes('INR:150'), said);
});
t('a row with no total adds nothing', () => assert.ok(!reach([{ total_minor: null, currency: 'INR' }]).includes('total')));

t('cheques search text: the amount is plain decimal text through bkPlainMinor, no divide and toFixed', () => {
  const src = read('cap-books-cheques.js');
  assert.ok(/bkPlainMinor\(c\.amount_minor, c\.currency\)/.test(src) && !/Math\.pow\(10, bkDec\(c\.currency\)\)\)\.toFixed/.test(src));
});
t('the CRM money word is an absolute value without arithmetic', () => {
  const src = read('cap-crm-dues.js'), at = src.indexOf('function crmMoneyWord(');
  const fn = src.slice(at, src.indexOf('\n}\n', at) + 3);
  assert.ok(!/0 - minor/.test(fn));
  const ctx2 = { bkMoney: (m, c) => c + ':' + m, CRM: { currency: 'INR' } };
  vm.createContext(ctx2); vm.runInContext(fn, ctx2);
  assert.strictEqual(vm.runInContext('crmMoneyWord(-250)', ctx2), 'INR:250');
  assert.strictEqual(vm.runInContext('crmMoneyWord(250)', ctx2), 'INR:250');
  assert.strictEqual(vm.runInContext('crmMoneyWord(0)', ctx2), 'INR:0');
});
t('the bank demo counts its lines under a count name, not a money name', () => {
  const src = read('bank-demo.js');
  assert.ok(/toGo: lineCount - inBooks/.test(src) && !/total - inBooks/.test(src));
});
console.log('money-std-1219w-web: ' + pass + ' ok');
