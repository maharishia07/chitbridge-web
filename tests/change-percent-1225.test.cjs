/* 25 Dec 2026: big and small numbers. ONE rule for every change percent (app/ui-money.js) and ONE way to show a tax number (app/helpers.js). Guards: no second copy of either. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const scripts = (dir) => fs.readdirSync(path.join(__dirname, '..', dir)).filter((name) => name.endsWith('.js')).map((name) => dir + '/' + name);
const files = scripts('public/app').concat(scripts('public/engine'));

/* the rule */
const context = vm.createContext({});
vm.runInContext(read('public/app/ui-money.js'), context);
const money = context.CBUiMoney;
assert.strictEqual(money.percentText(1250, true, 50000, 'AUD'), '+12.5%');
assert.strictEqual(money.percentText(999999999998000, true, 1, 'AUD'), '', 'a base under 1.00 has no percent');
assert.strictEqual(money.percentText(1000, true, 0, 'AUD'), '', 'a base of zero has no percent');
assert.strictEqual(money.percentText(1000, true, -99, 'AUD'), '', 'a small credit base too');
assert.strictEqual(money.percentText(1000, true, 100, 'AUD'), '+10.0%', 'a base of exactly 1.00 counts');
assert.strictEqual(money.percentText(99900, true, 100000, 'AUD'), '+999.0%');
assert.strictEqual(money.percentText(15150826, true, 660030, 'AUD'), 'over 999%');
assert.strictEqual(money.percentText(-150000, true, 660030, 'AUD'), 'down over 999%');
assert.strictEqual(money.percentText(2000, false), '20.0%', 'a share needs no base');

/* no second rule: a change percent is never built by hand */
const own = /(change|yoy|growth|delta)[A-Za-z_]*[^;\n]{0,80}(toFixed\(\d\)\s*\+\s*'%'|\+\s*'%')|\/\s*100\s*\+\s*'%'[^\n]*change/i;
const allowed = { 'public/app/ui-money.js': true, 'public/app/cap-mis-trend.js': true, 'public/engine/chart-draw-rows.js': true };
for (const file of files) {
  const text = read(file);
  text.split('\n').forEach((line, at) => {
    if (!allowed[file] && own.test(line) && !/rule\.pct_bp/.test(line)) assert.fail(file + ':' + (at + 1) + ' builds a change percent itself; use CBUiMoney.percentText');
    for (const call of line.match(/bkPct\([^()]*change[^()]*\)/gi) || []) assert.ok(call.split(',').length >= 3, file + ':' + (at + 1) + ' a change percent is drawn without its base: ' + call);
  });
}
for (const file of ['public/app/cap-mis-trend.js', 'public/engine/chart-draw-rows.js']) assert.ok(read(file).includes('percentOutside('), file + ' keeps the one no-percent rule');

/* the tax number: one formatter */
for (const file of files) {
  if (file === 'public/app/helpers.js' || file.startsWith('public/app/country-lab') || file.startsWith('public/engine/')) continue;
  assert.ok(!/(verdict|abn|trn|gstin)[^\n;]*\.formatted\b/.test(read(file)), file + ' formats a tax number itself; use taxNumberShown (app/helpers.js)');
}
for (const file of ['public/app/tax-registration.js', 'public/app/cap-country-tax.js', 'public/app/cap-suppliers.js']) assert.ok(read(file).includes('taxNumberShown('), file + ' shows a tax number through the one helper');

console.log('change percent and tax number: ok');
