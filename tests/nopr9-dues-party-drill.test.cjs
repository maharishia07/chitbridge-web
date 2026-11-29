/**
 * tests/nopr9-dues-party-drill.test.cjs — R5#14 (recheck R6, 29 Nov): "Who owes whom" figures could not be opened. A party row opens THAT party's ledger on the control account the server names
 * (GET /dues?control=1 tb_control.<side>.code, then GET /ledger/<code>?party=<id>); a total row opens nothing; the report row says drill: 'party'.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public/app/');
const reports = fs.readFileSync(dir + 'books-grant-reports.js', 'utf8'), view = fs.readFileSync(dir + 'books-grant-view.js', 'utf8'), drill = fs.readFileSync(dir + 'books-grant-drill.js', 'utf8');
assert.ok(/k: 'dues'[^\n]*drill: 'party'/.test(reports), 'the Who owes whom report drills');
/* the ledger read of a party carries ?party=<id> and the title names the party */
const calls = [];
const root = { esc: (s) => String(s), tx: (s) => s, document: { getElementById: () => null }, shopStamp: String, shopDay: String, CBBooksActing: { headers: () => ({}), figure: String }, CBBooksGrantApi: { run: (call, key, o) => { calls.push({ key, query: o.query, params: o.params }); return Promise.resolve({ lines: [], account: { code: '1300', name: 'Debtors' }, currency: 'AUD', from: '2026-07-01', to: '2026-11-29' }); } } };
root.window = root; vm.createContext(root);
vm.runInContext(drill, root);
const shown = [];
const ctx = { call: () => {}, sheet: (h) => shown.push(h), mountList: () => {}, mk: null, ev: null };
(async () => {
  await root.CBBooksGrantDrill.openLedger(ctx, { code: '1300', name: 'Debtors' }, { id: 'p-1', name: 'Harbour Cafe' });
  assert.strictEqual(calls[0].params.account, '1300');
  assert.strictEqual(calls[0].query.party, 'p-1', 'the party travels');
  assert.ok(shown.some((h) => /1300 Debtors · Harbour Cafe/.test(h)), 'the title names the party');
  await root.CBBooksGrantDrill.openLedger(ctx, { code: '1300', name: 'Debtors' });
  assert.strictEqual(calls[calls.length - 1].query.party, undefined, 'an account ledger carries no party');
  assert.ok(view.includes("report.drill === 'party') openParty(ctx, row)") && /function openParty[\s\S]*tb_control[\s\S]*control\.code[\s\S]*row\.party_id/.test(view), 'the view opens the party on the server-named control account, and only a row with a party');
  console.log('nopr9-dues-party-drill: ok');
})();
