/* money-std3-grouped-text.test.cjs — the bank preview's moneyText now reads CBUiMoney.groupedText: the same text as the old float formatter on random cases (odd cents, every decimals), and the Amount sort the asset and cash lists use gives the sign of the old subtraction. */
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
global.CBMoney = require('../public/engine/money.js');
const Line = require('../public/app/bank-preview-line.js');
const sandbox = { console };
sandbox.window = sandbox; sandbox.CBMoney = global.CBMoney;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'ui-money.js'), 'utf8') + ';this.Unit = CBUiMoney', sandbox);
let ran = 0;
const ok = (name) => { ran++; console.log('ok - ' + name); };

const oldText = (money, currency) => {
  const minor = money && typeof money === 'object' ? +money.amount_minor || 0 : +money || 0, code = (money && money.currency) || currency, digits = code ? global.CBMoney.decimals(code) : 2;
  return (code ? code + ' ' : '') + (minor < 0 ? '-' : '') + (Math.abs(minor) / Math.pow(10, digits)).toLocaleString('en-AU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
let seed = 12345;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
for (const code of ['AUD', 'INR', 'JPY', 'KWD', 'AED', 'NZD']) {
  for (let at = 0; at < 3000; at++) {
    const minor = Math.floor((rand() * 2 - 0.4) * Math.pow(10, Math.floor(rand() * 13))), carried = at % 3 ? { amount_minor: minor, currency: code } : minor;
    assert.strictEqual(Line.moneyText(carried, at % 3 ? undefined : code), oldText(carried, at % 3 ? undefined : code), 'same text for ' + JSON.stringify([carried, code]));
  }
}
ok('moneyText = the old formatter on 18,000 random amounts (odd cents, 0/2/3 decimals, negatives)');
assert.strictEqual(sandbox.Unit.groupedText(220000, 'AUD'), '2,200.00');
assert.strictEqual(sandbox.Unit.groupedText(-5, 'JPY'), '-5');
assert.strictEqual(sandbox.Unit.groupedText(-1235, 'KWD'), '-1.235');
assert.strictEqual(sandbox.Unit.groupedText(7, 'AUD'), '0.07');
assert.throws(() => sandbox.Unit.groupedText(5), /currency code/, 'no code is refused');
assert.throws(() => Line.moneyText(5), /currency code/, 'moneyText with no code is refused too');
ok('groupedText: grouping, sign, the currency\'s own decimals');

for (let at = 0; at < 3000; at++) {
  const first = Math.floor(rand() * 500) * 37 - 300, second = rand() < 0.3 ? first : Math.floor(rand() * 500) * 37 - 300;
  assert.strictEqual(Math.sign(sandbox.Unit.amountOrder({ amount_minor: first, currency: 'INR' }, { amount_minor: second, currency: 'INR' })), Math.sign(first - second));
  assert.strictEqual(sandbox.Unit.wholeOp('diffWhole', first, second, 'INR') === 0, first === second);
}
ok('the Amount sort and the equal test give what the plain subtraction gave');
console.log(ran + ' passed');
