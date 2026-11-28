/** drift-15-usage-hidden.test.cjs — Plan & usage draws a withheld cost (api: null + cost_hidden) as "hidden", never $0 (DRIFT 15, 28 Nov 2026). Run: node tests/drift-15-usage-hidden.test.cjs */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-admin.js'), 'utf8');
const a = src.indexOf('function _usageMoney(n) {');
assert(a >= 0, '_usageMoney exists');
let d = 0, j = src.indexOf('{', a), end = j;
for (; end < src.length; end++) { if (src[end] === '{') d++; if (src[end] === '}' && --d === 0) break; }
const cx = vm.createContext({ tx: (x) => x });
vm.runInContext(src.slice(a, end + 1) + '\nthis.f = _usageMoney;', cx);
assert.strictEqual(cx.f(null), 'hidden', 'a withheld cost says hidden');
assert.strictEqual(cx.f(0.054), '$0.054', 'the owner figure is unchanged');
assert.strictEqual(cx.f(0), '$0.00', 'a true zero is still $0.00');
console.log('drift-15-usage-hidden: all ok');
