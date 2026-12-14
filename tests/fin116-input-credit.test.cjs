/* FIN-116 / FIN-116b: the Bank sheet claims input credit ONLY when the server's word (country-setup tax.input_credit) is true; false, absent and unread claim none and the sheet's first words say which. The one reader of the word is CBTaxReg.creditOf. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
const sheet = read('cap-bank-sheet.js'), reg = read('tax-registration.js');
const part = (src, name) => { const at = src.indexOf('function ' + name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
/* the one reader, loaded the way the page loads it */
const ctx0 = { Promise, Date }; ctx0.window = ctx0; vm.createContext(ctx0); vm.runInContext(reg, ctx0);
const creditOf = (answer) => ctx0.CBTaxReg.creditOf(answer);
const sends = (credit) => { const ctx = { BKSH: { inputCredit: credit } }; vm.createContext(ctx); vm.runInContext(part(sheet, 'bkshInputCredit') + ';this.out=bkshInputCredit();', ctx); return JSON.stringify(ctx.out); };
const words = (credit, registration) => { const ctx = { BKSH: { inputCredit: credit, regSaid: '' }, txf: (text) => text, packWord: () => 'GST' }; vm.createContext(ctx); vm.runInContext(part(sheet, 'bkshFirstWords') + ';this.out=bkshFirstWords({ ok: true }, ' + JSON.stringify(registration) + ');', ctx); return ctx.out; };
const setup = (tax) => ({ tax });
/* IN regular, IN composition, IN unregistered, AU registered, key absent, read failed */
assert.strictEqual(creditOf(setup({ registered: true, input_credit: true })), true, 'IN regular: the server says true');
assert.strictEqual(creditOf(setup({ registered: true, input_credit: false })), false, 'IN composition: the server says false');
assert.strictEqual(creditOf(setup({ registered: false, input_credit: false })), false, 'IN unregistered: the server says false');
assert.strictEqual(creditOf(setup({ registered: true, input_credit: true, country: 'AU' })), true, 'AU registered: untouched, true');
assert.strictEqual(creditOf(setup({ registered: true })), null, 'key absent is unknown, never yes');
assert.strictEqual(creditOf(null), null, 'a failed read is unknown');
assert.strictEqual(creditOf(setup({ input_credit: 'yes' })), null, 'a non-boolean is unknown');
/* the sheet */
assert.strictEqual(sends(true), '{}', 'true claims (the engine default)');
for (const credit of [false, null, undefined]) assert.strictEqual(sends(credit), '{"input_credit":false}', 'no credit for ' + credit);
assert.strictEqual(words(true, true), '', 'a claiming shop: no words');
assert.ok(/not known/.test(words(null, true)), 'unknown is said');
assert.ok(/may not claim/.test(words(false, true)), 'false is said');
assert.ok(/\.\.\.bkshInputCredit\(\)/.test(sheet), 'the controller spreads it into suggestOpts');
assert.ok(!/BKSH\.taxRegistered === false \? \{ input_credit/.test(sheet), 'the second reader (registered === false) is gone');
console.log('fin116-input-credit ok (14 checks)');
