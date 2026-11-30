/* FIN-116: the Bank sheet passes input_credit:false in suggestOpts only when the shop SAID it is not registered (registered, unknown and unread pass nothing) */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8');
const at = src.indexOf('function bkshInputCredit'), code = src.slice(at, src.indexOf('\n}\n', at) + 3);
const run = (answer) => { const ctx = { BKSH: { taxRegistered: answer } }; vm.createContext(ctx); vm.runInContext(code + ';this.out=bkshInputCredit();', ctx); return JSON.stringify(ctx.out); };
assert.strictEqual(run(false), '{"input_credit":false}', 'said not registered');
for (const answer of [true, null, 'unread']) assert.strictEqual(run(answer), '{}', 'passes nothing for ' + answer);
assert.ok(/\.\.\.bkshInputCredit\(\)/.test(src), 'the controller spreads it into suggestOpts');
console.log('fin116-input-credit ok (4 checks)');
