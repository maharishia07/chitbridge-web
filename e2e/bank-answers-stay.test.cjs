'use strict';
// @type: unit
/**
 * bank-answers-stay.test.cjs - W-13 and W-08 (walk 5 Dec 2026), no browser. (1) a proposal with no tax still says its tax kind (a wrong GST-free pick is visible); (2) "Use this account" with the tax kind missing keeps the chosen account and asks for the kind; (3) the account box is in an open line's answers without the "Someone or something else" detour.
 * OWNS      source-level guards on bank-preview-ui.js and bank-preview-ui-parts.js
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const ui = read('bank-preview-ui.js'), parts = read('bank-preview-ui-parts.js');
assert.ok(/if \(!taxRecord\.tax_minor\) return taxRecord\.kind \? ' No '/.test(parts), 'taxWordsOf names the kind when there is no tax');
assert.ok(/picks\[key\] = \{ account: account, tax_kind: answers\.tax_kind \}/.test(ui) && /Choose the tax kind too/.test(ui), 'a press without the tax kind is refused in words and remembers the account');
assert.ok(/ctx\.picks\[item\.key\]\)\.account|\(ctx\.picks\[item\.key\] \|\| \{\}\)\.account/.test(parts), 'the account select is painted with what was picked');
assert.ok(!/kind && !ctx\.opened\[item\.key\] \? ''/.test(ui + parts), 'no answer box hides behind "Someone or something else"');
console.log('ok bank-answers-stay: 4 checks');
