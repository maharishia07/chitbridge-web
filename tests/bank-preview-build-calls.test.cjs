/* tests/bank-preview-build-calls.test.cjs - GUARD (batch 1138): every painter public/app/bank-preview-ui-parts.js and public/app/bank-preview-ui-asks.js declare as `addXxx(ctx)` is called by that file's build(ctx), in the order that matters. A readability split once replaced `addTaxWords(ctx)` with a second `addAsks(ctx)` and the money words of a statement line went missing; the orphan guard saw it, this test names it. Run: node tests/bank-preview-build-calls.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
/** the add* painters a file declares and the ones its build(ctx) calls, in order */
function calls(src) {
  const a = src.indexOf('function build(ctx) {'); assert(a > 0, 'build(ctx) exists');
  const body = src.slice(a, src.indexOf('\n  }', a));
  return { declared: [...src.matchAll(/function (add[A-Z]\w*)\(ctx\)/g)].map((m) => m[1]), called: [...body.matchAll(/(add[A-Z]\w*)\(ctx\);/g)].map((m) => m[1]), body };
}
const parts = calls(read('bank-preview-ui-parts.js')), asks = calls(read('bank-preview-ui-asks.js'));
[parts, asks].forEach((one) => one.declared.forEach((name) => assert(one.called.includes(name), name + ' is declared but its build(ctx) never calls it (a split dropped the call)')));
console.log('  ok  every add* painter is called by its build(ctx): ' + (parts.declared.length + asks.declared.length));
assert.strictEqual(asks.called.filter((n) => n === 'addAsks').length, 1, 'addAsks is called once');
assert(parts.called.indexOf('addTaxWords') === 0, 'addTaxWords comes first: the money words every later painter reads');
assert(asks.called.indexOf('addAsks') >= 0 && asks.called.indexOf('addNextAsk') > asks.called.indexOf('addAsks'), 'addNextAsk comes after addAsks (not necessarily next: addSupplierAsk now sits between, FIN-new-2; askedBox reads the tax kind and tax office boxes it puts on ctx)');
assert(asks.called.indexOf('addPartyAsks') === asks.called.indexOf('addNextAsk') + 1, 'addPartyAsks follows addNextAsk');
console.log('  ok  addTaxWords first, addAsks once, addNextAsk after addAsks, addPartyAsks right after addNextAsk');
/* the asks module is built where the questions stood: after the entry words, before the line note that reads askedBox */
assert.strictEqual((parts.body.match(/Asks\.build\(ctx\);/g) || []).length, 1, 'build(ctx) of the parts calls Asks.build(ctx) once');
assert(parts.body.indexOf('Asks.build(ctx);') > parts.body.indexOf('addEntryWords(ctx);') && parts.body.indexOf('Asks.build(ctx);') < parts.body.indexOf('addLineNote(ctx);'), 'Asks.build(ctx) sits after addEntryWords and before addLineNote');
console.log('  ok  the questions are built once, in their old place');
