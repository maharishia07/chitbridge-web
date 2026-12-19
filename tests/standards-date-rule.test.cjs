/* The Standards page lists the date rule (the owner, walk 3 Dec 2026): one build row, with its sources and its two checks. Fails if the row is removed. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public', 'app');
const ctx = { window: {}, tx: (s) => s }; /* cap-standards.js paints its proof rows with tx() at load */ vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PUB, 'cap-standards.js'), 'utf8') + fs.readFileSync(path.join(PUB, 'cap-standards-build.js'), 'utf8') + ';this.S = STANDARDS;', ctx);
const row = ctx.S.filter(r => r.id === 'build-date-shown')[0];
assert.ok(row, 'the date rule is a row of the register');
assert.strictEqual(row.g, 'How we build');
assert.ok(/YYYY-MM-DD/.test(row.rule) && /CBShopTime/.test(row.rule) && /CLDR/.test(row.rule) && /API-STANDARD/.test(row.rule), 'the rule names the stored form, the one formatter, CLDR and S11');
assert.ok(row.src.indexOf('rfc3339') > 0 && row.src2.indexOf('cldr.unicode.org') > 0, 'both sources are named');
for (const t of ['date-one-formatter.test.cjs', 'date-box-shop-format.test.cjs']) {
  assert.ok(row.chk.indexOf(t) > 0, 'check named: ' + t);
  assert.ok(fs.existsSync(path.join(__dirname, t)), 'check exists: ' + t);
}
console.log('ok: the date rule is on the Standards page');
