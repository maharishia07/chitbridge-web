'use strict';
// @type: unit
/**
 * bank-transfer-other-side-1223.test.cjs - BANK-TRANSFER-OTHER-SIDE-1 (23 Dec 2026), web half. A statement of a bank ledger the owner added (no cash or bank role) tells the engine its own ledger
 * (statement_account { code, name }) at the three places the transfer answer is built and read; the main bank's own statement tells it nothing (undefined), so its list and its entries are exactly as before.
 *
 * OWNS      the proof that (1) bkshStatementOwn answers { code, name } for a roleless statement ledger and undefined for the role-bank, (2) the sheet's one options bag (suggestOpts.statement_account), the answer list
 *           (bank-preview-ui-parts whatIsThis call) and the projection (bank-preview.js project opts.statement_account) all read it: a source pin on the three lines, since each is one expression that nothing else exercises without a browser.
 * HAND FIGURES  none (names and codes). Made-up shop: 1500 Business bank account (role bank), 1501 Savings account 4411 (no role).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-transfer-other-side-1223.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* (1) the helper, run in a vm with the page's globals it reads */
const sheet = src('cap-bank-sheet.js'), settle = src('cap-bank-settle.js');
const pick = (code, name) => { const at = code.indexOf(name); assert.ok(at >= 0, name + ' is in the file'); return code.slice(at); };
function helperFor(stmtAcct) {
  const accts = [{ code: '1500', name: 'Business bank account', role: 'bank' }, { code: '1501', name: 'Savings account 4411', role: null }];
  const ctx = { bkshBook: () => ({ stmtAcct, acct: '1500', accts }), bkshStatementAccount: () => accts.find((a) => a.code === stmtAcct), bkbModeOf: (list, code) => ((list.find((a) => String(a.code) === String(code)) || {}).role) || null };
  vm.createContext(ctx);
  const fn = (code, name) => pick(code, 'function ' + name).split('\n/**')[0];
  vm.runInContext(fn(settle, 'bkbRoleless') + '\n' + fn(settle, 'bkshStatementOwn'), ctx);
  return ctx.bkshStatementOwn;
}
assert.strictEqual(JSON.stringify(helperFor('1501')()), JSON.stringify({ code: '1501', name: 'Savings account 4411' })); /* the vm has its own Object: compare as text */
ok('the statement of the savings ledger (no role) reads as its own ledger { code, name }');
assert.strictEqual(helperFor('1500')(), undefined);
ok('the statement of the main bank reads as nothing: the engine keeps its old list');

/* (2) the three readers */
assert.ok(/'statement_account', \{ enumerable: true, get: bkshStatementOwn \}/.test(sheet), 'suggestOpts carries statement_account');
assert.ok(/statementOwn: bkshStatementOwn/.test(sheet), 'the answer sheet is given statementOwn');
assert.ok(/statement_account: cfg\.statementOwn \? cfg\.statementOwn\(\) : undefined/.test(src('bank-preview-ui-parts.js')), 'the answer list asks the engine with statement_account');
assert.ok(/statement_account: opts\.suggestOpts && opts\.suggestOpts\.statement_account/.test(src('bank-preview.js')), 'the projection reads the line against the statement ledger');
ok('suggestOpts, the answer list and project() all carry statement_account');
/* (3) G2 wording: a transfer entry names the statement's own ledger by its name, never its code */
assert.ok(/function transferLegName\(cfg, leg, lines, plain\)/.test(src('bank-preview-ui-parts.js')) && /legWords\(item\.entry\.lines, moneyIn, function \(leg\) \{ return transferLegName\(cfg, leg, item\.entry\.lines, legName\)/.test(src('bank-preview-ui-parts.js')), 'the entry note names the statement ledger by its name');
ok('the transfer words say the account name, not 1501');
/* (4) P1-5: an account added from the transfer answer reaches the page's own list at once */
assert.ok(/BANK_PAGE\.accts = bkshBook\(\)\.accts/.test(sheet), 'bkshAddOwnAccount refreshes BANK_PAGE.accts');
ok('an added account is known to Bank home without a reload');
console.log(ran + ' passed');
