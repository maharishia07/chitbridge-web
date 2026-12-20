/* tomajor-adopt-1220.test.cjs — CBUiMoney.minorToMajor (the web's one minor -> major, engines v1.163.0 CBMoney.toMajor) gives the OLD figure on random cases: exact equality (===) in AUD JPY KWD INR BHD USD, odd cents, negatives, string and null minors; no currency and a non-whole minor keep their old answer; the ledger currency still fills a missing code */
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const CBMoney = require('../public/engine/money.js');
const load = (extra) => {
  const sandbox = Object.assign({ console, CBMoney }, extra || {});
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'ui-money.js'), 'utf8') + ';this.Unit = CBUiMoney', sandbox);
  return sandbox.Unit;
};
const Unit = load();
let ran = 0;
const ok = (name) => { ran++; console.log('ok - ' + name); };
/* the OLD sites: Number(minor || 0) / Math.pow(10, decimals(code)) */
const oldMajor = (minor, code) => Number(minor || 0) / Math.pow(10, code ? CBMoney.decimals(code) : 2);
let seed = 20261220;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b));
for (const code of ['AUD', 'JPY', 'KWD', 'INR', 'BHD', 'USD']) {
  for (let at = 0; at < 5000; at++) {
    const minor = Math.floor((rand() * 2 - 0.5) * Math.pow(10, Math.floor(rand() * 14))), given = at % 4 === 0 ? String(minor) : minor;
    assert.ok(same(Unit.minorToMajor(given, code), oldMajor(given, code)), 'same figure for ' + JSON.stringify([given, code]));
  }
}
ok('minorToMajor = the old division on 30,000 random figures (odd cents, 0/2/3 decimals, negatives, string minors)');
assert.strictEqual(Unit.minorToMajor(1234, 'INR'), 12.34);
assert.strictEqual(Unit.minorToMajor(1234, 'JPY'), 1234);
assert.strictEqual(Unit.minorToMajor(528, 'KWD'), 0.528);
assert.strictEqual(Unit.minorToMajor(-5, 'AUD'), -0.05);
ok('hand cases');
for (const [minor, code] of [[1234, undefined], [1234, ''], [1234, 'XXX'], [1234.5, 'AUD'], [-1234.5, 'AUD'], [null, 'AUD'], [undefined, 'AUD'], ['', 'AUD']]) {
  assert.ok(same(Unit.minorToMajor(minor, code), oldMajor(minor, code)), 'tolerant ' + JSON.stringify([minor, code]));
}
ok('no currency, a non-whole or blank minor keep their old answer');
let called = 0;
const probe = Object.assign(Object.create(CBMoney), { toMajor: (minor, code) => { called++; return CBMoney.toMajor(minor, code); } });
const Probed = load({ CBMoney: probe });
Probed.minorToMajor(1234, 'AUD');
assert.strictEqual(called, 1);
ok('a listed currency goes through CBMoney.toMajor (fails if the helper stops calling it)');
const Ledger = load({ BK: { cur: 'JPY' } });
assert.strictEqual(Ledger.minorToMajor(1234), 1234);
assert.strictEqual(Ledger.minorToMajor(1234, 'AUD'), 12.34);
ok('a missing code reads the ledger currency as CBUiMoney.decimals always did');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
for (const f of ['cap-books.js', 'accounts-bills.js', 'cap-daybook-view.js', 'chit-sheet.js', 'cap-period.js']) {
  assert.ok(/CBUiMoney\.minorToMajor\(/.test(src(f)), f + ' reads the one helper');
  assert.ok(!/\/ Math\.pow\(10, (bkDec|dec|decimals)/.test(src(f)), f + ' has no hand conversion left');
}
ok('the five files read the one helper and hold no hand conversion');
console.log(ran + ' ok');
