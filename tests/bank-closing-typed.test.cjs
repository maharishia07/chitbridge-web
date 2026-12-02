/**
 * bank-closing-typed.test.cjs - api #1618 twin (REQ-STATEMENT-CLOSING section 6): the sign-off says whether the closing was TYPED, and the keep call sends the file's OWN closing, never a typed figure.
 * Hand cases (AUD cents): (1) a file that states its closing 2149100 -> typed false, file closing 2149100; (2) a file with no stated closing but a last-line balance 2121250 -> typed false, closing 2121250;
 * (3) a file with neither and the owner typed 21,491.00 -> typed true, file closing null (never sent as the file's); (4) nothing at all (the signed month record stands in) -> typed null, key left out.
 * Break check: let bankStoreFileClosing return the typed figure and case 3 fails.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
const cut = (name) => { const at = src.indexOf('function ' + name + '('); assert(at >= 0, name + ' is gone'); let depth = 0, i = src.indexOf('{', at); const start = at; for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; } return src.slice(start, i + 1); };
const bankStoreState = { view: { bal: '' } };
const bkToMinor = (text) => Math.round(parseFloat(String(text).replace(/,/g, '')) * 100);
const { bankStoreFileClosing, bankStoreTypedClosing } = new Function('bankStoreState', 'bkToMinor', cut('bankStoreFileClosing') + cut('bankStoreTypedClosing') + '; return { bankStoreFileClosing, bankStoreTypedClosing };')(bankStoreState, bkToMinor);
const file = (closing, last) => ({ closing_minor: closing, lines: last == null ? [] : [{ balance_minor: last }] });
assert.strictEqual(bankStoreTypedClosing(file(2149100, 1)), false); assert.strictEqual(bankStoreFileClosing(file(2149100, 1)), 2149100);
assert.strictEqual(bankStoreTypedClosing(file(null, 2121250)), false); assert.strictEqual(bankStoreFileClosing(file(null, 2121250)), 2121250);
bankStoreState.view.bal = '21,491.00';
assert.strictEqual(bankStoreTypedClosing(file(null, null)), true); assert.strictEqual(bankStoreFileClosing(file(null, null)), null);
bankStoreState.view.bal = '';
assert.strictEqual(bankStoreTypedClosing(file(null, null)), null);
console.log('  ok  bank-closing-typed: typed true only when the owner typed it; the file closing is never a typed figure');
