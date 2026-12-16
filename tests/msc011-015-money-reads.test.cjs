/* MSC-011 / MSC-015: the chits roll-up no longer adds different currencies into one number (no `s`); the cart's tax with no engine loaded is "not known" (null), never a second rounding rule. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..', 'public');
const cart = fs.readFileSync(path.join(root, 'app', 'cart.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
const cut = (src, head, tail) => { const at = src.indexOf(head); assert(at >= 0, head); return src.slice(at, src.indexOf(tail, at) + tail.length); };

// MSC-015 · hand figure: 18% of 1000 = 180 with the engine; with no engine the old fallback said 180 from its own rounding, now null
const taxFn = cut(cart, '  function taxOfNet_', '\n  }\n');
const run = (T) => vm.runInNewContext('var root = { CBTax: T }; function roundMoney_(x) { return Math.round(x * 100) / 100; }\n' + taxFn + '; taxOfNet_', { T })(1000, 18, false);
assert.strictEqual(run(undefined), null, 'no engine, exclusive: not known');
assert.strictEqual(run({}), null, 'engine without splitLineTax: not known');
assert.strictEqual(run({ splitLineTax: () => ({ tax: 180 }) }), 180, 'engine answers: its figure');
assert.strictEqual(vm.runInNewContext('var root = { CBTax: undefined }; function roundMoney_(x){return x}\n' + taxFn + '; taxOfNet_')(1000, 18, true), null, 'inclusive stays null');

// MSC-011 · two currencies in one status group: the buckets carry rows per currency and no cross-currency sum
const fn = cut(app, 'function rollupBuckets()', '\n  return buckets;\n}\n');
const UI = { rollup: [{ key: 'pending', chits: 2, total_value: 1100, by_currency: [{ currency_code: 'INR', total_value: 1000 }, { currency_code: 'USD', total_value: 100 }] }] };
const b = vm.runInNewContext(fn + '; rollupBuckets()', { UI });
assert.strictEqual(b.open.c, 2);
assert.strictEqual(b.open.rows.map((r) => r.currency + r.amt).join(), 'INR1000,USD100');
assert.strictEqual('s' in b.open, false, 'no single sum across currencies');
console.log('msc011-015-money-reads ok');
