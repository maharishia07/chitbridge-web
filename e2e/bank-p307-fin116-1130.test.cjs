'use strict';
// @type: unit
/**
 * bank-p307-fin116-1130.test.cjs - bizbank P3-07, FIN-116 and the BRS gap, on the real vendored engines (public/engine/bank-recon.js, bank-recon-match.js, bank-entry.js, bank-brs.js at v1.111.1).
 * OWNS      P3-07: the 30 Nov ACCOUNT FEE 15.00 was posted from the NOVEMBER file (client_ref bank:nov-fee-1, entry MJ/41). The December file's 3 Dec ACCOUNT FEE 15.00 (C:/dev/toolset/sitfull/bizbank/bizbank-statement-dec.csv)
 *           is 3 days away, same amount and side: with the posted map and this file's line refs it must NOT pair with entry 41. FIN-116: input_credit:false claims no GST (330.00 inclusive: registered GST 3000 net 30000; not registered the whole 33000, no tax).
 *           gap_minor: the statement figure less the books figure (10500 - 10000 = 500) while difference_minor stays the unexplained remainder. Fails on the engines at v1.110.x (the match ignores posted/line_refs, gap_minor absent).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-p307-fin116-1130.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', 'public', 'engine');
globalThis.CBRegulation = { DEFAULT: 'AU', packFor: () => ({ bank: null }), resolve: () => ({ bank: null }) }; /* the engine wants a regulation pack at load; match and brs need none of it */
const recon = require(path.join(root, 'bank-recon.js'));
let ran = 0;
const ok = (what) => console.log('  ok  ' + what, ++ran && '');

/* the December file's two lines, as bizbank-statement-dec.csv has them (the 3 Dec fee is a debit of 15.00) */
const dec = [{ date: '2026-12-03', narration: 'ACCOUNT FEE', debit_minor: 1500, credit_minor: 0 }];
const nov = { id: 'MJ/41#1', entry_no: 'MJ/41', date: '2026-11-30', dr_minor: 0, cr_minor: 1500, ref: null };
const asked = recon.match(dec, [nov], { window_days: 3, line_refs: ['bank:dec-fee-1'], posted: { 'bank:nov-fee-1': 'MJ/41' } });
assert.strictEqual(asked.matched.length, 0, 'P3-07: the 3 Dec fee paired with the 30 Nov entry');
assert.strictEqual(asked.unmatched_stmt.length, 1);
ok('P3-07: the 3 Dec fee 15.00 does not match the 30 Nov entry posted from the November file, it stays unmatched (to be proposed)');
const own = recon.match(dec, [nov], { window_days: 3, line_refs: ['bank:dec-fee-1'], posted: { 'bank:dec-fee-1': 'MJ/41' } });
assert.strictEqual(own.matched.length, 1);
ok('an entry made from THIS file\'s own line still pairs');

/* FIN-116: the caller (public/app/cap-bank-sheet.js bkshInputCredit) hands the engine input_credit:false unless the SERVER's word (tax.input_credit, FIN-116b) is true; the engine's own split (registered 330.00 -> GST 3000, net 30000; input_credit:false -> no tax, whole 33000)
   is proved in chitbridge-engines tests/bank-input-credit-fin116.test.js at v1.111.1, which this repo adopts */
const vm = require('vm'), fs = require('fs');
const sheet = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8');
const at = sheet.indexOf('function bkshInputCredit'), end = sheet.indexOf(String.fromCharCode(10) + '}' + String.fromCharCode(10), at) + 3;
const sb = { BKSH: { inputCredit: false } };
vm.createContext(sb);
vm.runInContext(sheet.slice(at, end) + String.fromCharCode(10) + 'this.fn = bkshInputCredit;', sb);
assert.deepStrictEqual({ ...sb.fn() }, { input_credit: false });
ok('FIN-116b: a shop the server says may not claim passes input_credit:false (no GST input claimed)');
sb.BKSH.inputCredit = true; assert.deepStrictEqual({ ...sb.fn() }, {}); for (const answer of [null, undefined]) { sb.BKSH.inputCredit = answer; assert.deepStrictEqual({ ...sb.fn() }, { input_credit: false }); }
ok('FIN-116b: only the server\'s true passes nothing (the engine default claims); unknown claims none');
assert.ok(/gap_minor/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8')) && !/bank_balance_minor - worked/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8')));
ok('the band reads worked.gap_minor, the browser subtracts nothing');

const BRS = require(path.join(root, 'bank-brs.js')); /* the BRS builder, handed the smallest helper set it asks for (no pack needed for the gap) */
const brs = BRS.statement({ asOf: '2026-11-30', country: 'AU', currency: 'AUD', bookBalance_minor: 10000, bankBalance_minor: 10500, unmatched_ledger: [], unmatched_stmt: [] }, { bankOf: () => ({ pack: { currency: 'AUD' }, bank: { keywords: {} } }), decimalsOf: () => 2, rulesFor: () => ({}), hasWord: () => false, dateOf: (d) => d });
assert.strictEqual(brs.gap_minor, 500);
ok('gap_minor: the statement figure less the books figure, worked by the engine (500)');
console.log('\n  ' + ran + ' passed');
