/* tests/r8-see-them-list.test.cjs: AU R8 (R5 #3), Banksia: See them lists PY/…000001 (GST 15.00), PV/…000001 (GST 60.00) AND the return MJ/…000003 (30.00 netted), and says 75.00 - 30.00 = 45.00 = the banner. Runs the Day book's real Evidence filter. */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const cut = (from, to) => src.slice(src.indexOf(from), src.indexOf(to));
const code = cut('function bkDvClaimReturn', 'function bkDvEvState') + cut('function bkDvEvState', 'function bkDvEvRank') + cut('function bkDvEvMatch', '/** the fifth filter') +cut('function bkDvEvidenceFilter', "/** the Day book's filters");
const ctx = { tx: (s) => s, CBEvidence: { words: { flag: 'No tax invoice' }, stateOf: (ev) => (ev.flag === 'no_tax_invoice' ? { key: 'flag' } : { key: 'none' }) }, BK: { dvTie: null } };
vm.createContext(ctx); vm.runInContext(code, ctx);
const entries = [
  { entry_id: 'e-py1', entry_no: 'PY/2026-27/000001', evidence: { flag: 'no_tax_invoice' } },
  { entry_id: 'e-pv1', entry_no: 'PV/2026-27/000001', evidence: { flag: 'no_tax_invoice' } },
  { entry_id: 'e-mj3', entry_no: 'MJ/2026-27/000003', evidence: { flag: null } },
  { entry_id: 'e-sv3', entry_no: 'SV/2026-27/000003', evidence: { flag: null } }];
const shown = (f) => entries.filter((e) => f.match(e, 'flag')).map((e) => e.entry_no);
let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('   ok   ' + n); } catch (e) { fail++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
t('without the claim the list is the two flagged purchases', () => assert.deepStrictEqual(shown(vm.runInContext('bkDvEvidenceFilter', ctx)(entries)), ['PY/2026-27/000001', 'PV/2026-27/000001']));
t('with the BAS claim the netted return is listed too, and the option stays (no count of its own)', () => {
  ctx.BK.dvTie = { returned_items: [{ entry_id: 'e-mj3', entry_no: 'MJ/2026-27/000003', tax_minor: 3000 }] };
  const f = vm.runInContext('bkDvEvidenceFilter', ctx)(entries);
  assert.deepStrictEqual(shown(f), ['PY/2026-27/000001', 'PV/2026-27/000001', 'MJ/2026-27/000003']);
  assert.strictEqual(f.options[0].label, 'No tax invoice', JSON.stringify(f.options)); /* ACC-467 (10 Dec): an option shows presence only; the one count of entries needing evidence is the api's `needs` in the one strip */
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
