'use strict';
// @type: unit
/**
 * money-std6-1221.test.cjs - bkMoney and bkFxText turn minor units into major through CBUiMoney.minorToMajor (engines money.toMajor), not a hand divide (money-std6-1221, web)
 *
 * OWNS      the figures on the real cap-books.js functions, worked by hand: 35000 AUD -> "AUD 350.00 @ 54.60", 1200 JPY -> "JPY 1,200", 528 OMR -> 0.528 (3 places),
 *           a foreign line keeps ITS OWN currency's places (not the shop's) · the source pin: neither function holds Math.pow(10 any more (red when the fix is undone)
 * CALLED BY ci.yml (the unit checks)
 * CARD      14-accounting/README
 * UNIT      public/app/cap-books.js · public/app/ui-money.js
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.window = globalThis;
globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} };
globalThis.CBMoney = require(pub('engine/money.js'));
globalThis.CBLocale = { number: (n, o) => n.toLocaleString('en-US', o) };
vm.runInThisContext(fs.readFileSync(pub('app/ui-field.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(pub('app/ui-money.js'), 'utf8'));
const src = fs.readFileSync(pub('app/cap-books.js'), 'utf8');
const cut = (name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
const box = { CBUiMoney: globalThis.CBUiMoney, CBLocale: globalThis.CBLocale, fmtMoney: (n, c) => c + ' ' + n.toFixed(CBMoney.decimals(c)) };
vm.createContext(box);
vm.runInContext(['bkCur', 'bkDec', 'bkMoney', 'bkFxText'].map(cut).join('\n'), box);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

assert.strictEqual(box.bkFxText({ currency: 'AUD', rate: 54.6, foreign_minor: 35000 }), 'AUD 350.00 @ 54.60');
assert.strictEqual(box.bkFxText({ currency: 'AUD', rate: '54.6025', foreign_minor: 35000 }), 'AUD 350.00 @ 54.6025');
assert.strictEqual(box.bkFxText({ currency: 'JPY', rate: 0.55, foreign_minor: 1200 }), 'JPY 1,200 @ 0.55');
assert.strictEqual(box.bkFxText({ currency: 'OMR', rate: 2.6, foreign_minor: 528 }), 'OMR 0.528 @ 2.60');
ok('bkFxText: 35000 AUD = 350.00, 1200 JPY = 1,200, 528 OMR = 0.528 (each in its own places)');
assert.strictEqual(box.bkMoney(123450, 'AUD'), 'AUD 1234.50');
assert.strictEqual(box.bkMoney(528, 'OMR'), 'OMR 0.528');
assert.strictEqual(box.bkMoney(-5, 'JPY'), 'JPY -5');
assert.strictEqual(box.bkMoney(0, 'INR'), 'INR 0.00');
ok('bkMoney: 123450 AUD = 1234.50, 528 OMR = 0.528, -5 JPY = -5, 0 = 0.00');
assert.ok(!/Math\.pow\(10/.test(cut('bkMoney')) && !/Math\.pow\(10/.test(cut('bkFxText')));
assert.ok(/CBUiMoney\.minorToMajor\(minor, currency\)/.test(cut('bkMoney')) && /CBUiMoney\.minorToMajor\(fx\.foreign_minor, fx\.currency\)/.test(cut('bkFxText')));
ok('source pin: both read CBUiMoney.minorToMajor with the row\'s own currency, no hand divide left');
console.log(ran + ' ok');
