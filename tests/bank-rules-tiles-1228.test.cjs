'use strict';
// @type: unit
/**
 * bank-rules-tiles-1228.test.cjs - the rules page's figures count the rules held, and it says about the open statement only what the engine's matcher says (28 Dec 2026; the accepted drawing of 29 Dec 2026).
 * OWNS      (1) the figures All / suggest / post / off count the rules held, learned answers among them; (2) the entries posted by rules are the server's counts, offered only where there are some;
 *           (3) "a higher rule takes its lines" is said from a statement by the engine's matcher, and nothing without a statement.
 * Gone by decision (29 Dec 2026, the drawing): the figures "of this client · general" and "waiting", and the column of waiting lines and their amount per rule.
 * CALLED BY node tests/bank-rules-tiles-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
globalThis.CBBankReconMatch = require('../public/engine/bank-recon-match.js');
const load = (name) => { const file = path.join(__dirname, '..', 'public', 'app', name); vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file }); };
load('cap-bank-written-rules.js');
load('cap-bank-rules-list.js');
require('./lib/rules-buttons.cjs')();
globalThis.tx =(text) => text;
globalThis.txf = (text, vars) => text.replace(/\{(\w+)\}/g, (_, key) => vars[key]);
globalThis.esc = (text) => String(text);
globalThis.BANK_PAGE = { stmtAcct: '090' };
globalThis.bkrEventOf = () => null; /* what a matched line posts is not this check's subject */

let figures = null;
const page = { figures: {}, list: {}, side: { setAttribute() {} } };
globalThis.CBPageTop = { draw: () => page, figures: (host, list) => { figures = list.map((one) => [one.key, one.n]); } };
globalThis.bkpRowsHtml = () => ''; /* the list's own lines are not this check's subject */
const rule = { id: 'r1', side: 'out', on: true, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'power' }] } };
const drawn = (conditions, rows) => {
  globalThis.BANK_RULES = { conditions, rows };
  vm.runInThisContext('bkpDraw')({ querySelector: () => null });
  return page.list.innerHTML;
};

const held = drawn([Object.assign({}, rule, { posted: 3 }), Object.assign({}, rule, { id: 'r2', posts: { limit_minor: 100 } }), Object.assign({}, rule, { id: 'r3', on: false, posted: 0 })], [{ on: true, key: 'water' }]);
assert.deepStrictEqual(figures, [['all', 4], ['ask', 2], ['auto', 1], ['off', 1]]);
assert.ok(held.includes('data-testid="bkp-posted-show"') && held.includes('Posted by rules: 3'), held.slice(-300));
assert.ok(!drawn([rule], []).includes('bkp-posted-show'));
console.log('ok  the figures count the rules held; posted entries are the server\'s own counts');

const speaks = { rule: { id: 'learned:0' } }, line = { narration: 'CITY POWER', date: '2027-01-05', debit_minor: 4000, credit_minor: 0 };
const hidden = vm.runInThisContext('bkpHidden');
assert.ok(hidden(rule, [{ line, speaks }]).includes('Never used: the rule for a learned answer stands higher'));
assert.strictEqual(hidden(rule, [{ line, speaks: { rule: { id: 'r1' } } }]), '');
assert.strictEqual(hidden(rule, [{ line: Object.assign({}, line, { narration: 'WATER' }), speaks }]), '');
assert.strictEqual(hidden(rule, null), '', 'no statement read: nothing is said about lines');
console.log('ok  lines are spoken of only where a statement is read, by the engine\'s matcher');
