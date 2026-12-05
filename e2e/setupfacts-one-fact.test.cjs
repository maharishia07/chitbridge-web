'use strict';
// @type: unit
/**
 * setupfacts-one-fact.test.cjs - walk 5 Dec 2026 W-03 · W-04 · W-11, the web half, no browser. One business fact, one home, every reader through it.
 * FINDING   W-03 Country setup closed the tax row after "Registered" with no number box; W-04 Your identity ignored the number Your business saved;
 *           W-11 the bank sheet asked the GST basis again although Country setup holds it (asked.basis), and a line said "asked above" with nothing above.
 * OWNS      (1) a registered shop with no number keeps the tax row open, both directions; (2) the bank sheet passes gst_basis ONLY for 'cash' or 'accrual' from the one countrySetup read, unset stays asked, an in-sheet answer wins;
 *           (3) a one-line sheet draws the basis question itself; (4) empty identity rows take the column.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
const fn = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' exists'); let depth = 0, i = text.indexOf('{', at); const start = at; for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(start, i + 1); };
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const country = src('app/cap-country.js');
const answered = new Function('CSU', fn(country, 'csuAnswered') + '; return csuAnswered;');
const csu = (edit, extra) => Object.assign({ edit, answered: {}, p: { done: true }, open: {} }, extra);
assert.strictEqual(answered(csu({ registered: true, number: '' }))('tax'), false, 'registered, no number: still being answered');
assert.strictEqual(answered(csu({ registered: true, number: '12345679016' }))('tax'), true, 'registered with a number: answered, row closes');
assert.strictEqual(answered(csu({ registered: false, number: '' }))('tax'), true, 'not registered needs no number');
ok('W-03: the tax row stays open while registered with no number (both directions)');

const sheet = src('app/cap-bank-sheet.js');
const basis = new Function(fn(sheet, 'bkshBasisOf') + '; return bkshBasisOf;')();
assert.strictEqual(basis({ asked: { basis: 'cash' } }), 'cash');
assert.strictEqual(basis({ asked: { basis: 'accrual' } }), 'accrual');
assert.strictEqual(basis({ asked: {} }), null, 'unset stays unset: asked, never defaulted');
assert.strictEqual(basis({ asked: { basis: 'monthly' } }), null, 'anything but cash or accrual is not a basis');
assert.strictEqual(basis(null), null);
const opt = new Function('BKSH', fn(sheet, 'bkshGstBasisOpt') + '; return bkshGstBasisOpt;');
assert.deepStrictEqual(opt({ gstBasis: 'cash' })(), { gst_basis: 'cash' });
assert.deepStrictEqual(opt({ gstBasis: null })(), {}, 'unset: nothing passed, the engine asks');
ok('W-11: the stored basis reaches the engine only when set');
assert.ok(/BKSH\.gstBasis = bkshBasisOf\(answer\)/.test(fn(sheet, 'bkshRegistered')), 'read from the SAME countrySetup answer, no second fetch');
assert.ok(/\.\.\.bkshInputCredit\(\), \.\.\.bkshGstBasisOpt\(\)/.test(sheet), 'suggestOpts carries it');
assert.ok(!/api\('countrySetup',\s*\{[^}]*body/.test(sheet), 'the sheet never writes the basis back');
const prev = src('app/bank-preview.js');
assert.ok(/Object\.assign\(\{\}, opts\.suggestOpts, preview\.answers,/.test(prev), 'an answer given in the sheet is merged AFTER the stored one and wins');
ok('W-11: an in-sheet answer wins; the sheet only reads');

const asks = src('app/bank-preview-ui-asks.js');
assert.ok(/if \(ctx\.cfg\.only && ctx\.cfg\.only\(\)\) return ctx\.basisQuestion\(\)/.test(asks) && /needs === 'gst_basis'\) return basisWait\(ctx\)/.test(asks), 'a one-line sheet asks the basis on the line itself');
assert.ok(/Waiting for your ' \+ taxWordOf\(\) \+ ' basis, asked above/.test(asks), 'the list keeps the pointer: its box IS above');
ok('W-11: the line asks where it says');

const shopJs = src('app/cap-shop.js');
assert.ok(/if \(held\) return fillEmptyIdentityRows\(held, shop\)/.test(shopJs) && /gstin: shop\.gstn, address: shop\.address/.test(shopJs), 'Your identity takes the column when its rows are empty');
ok('W-04: Your identity shows the number Your business saved');
console.log(ran + ' passed');
