'use strict';
// @type: unit
/**
 * g1-accounts-tax-ledgers.test.cjs - G1 (NW-13, AU4-06): a shop that said "not registered" is not offered the tax ledgers (Opening balances, Add a ledger)
 * nor the return's menu entry; registered and unknown shops are offered both. One reader: CBTaxReg (app/tax-registration.js).
 *
 * OWNS      the proof of obOffered/obTaxRoles (cap-opening.js) and taxNavHid (accounts.html), for AU, IN and AE packs, in the three states true / false / null
 * CALLED BY ci.yml (QA gate, beside g1-tax-registration); by hand: node e2e/g1-accounts-tax-ledgers.test.cjs
 * FLOW      vm: load the reader with a fake api, extract the two functions from their files, run them on the pack's own tax roles
 * CARD      28-platform-and-operations/country-setup
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { pageText } = require('./lib/page-text.cjs');
const pub = path.join(__dirname, '..', 'public');
const read = (file) => fs.readFileSync(path.join(pub, file), 'utf8');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };
const take = (src, name) => { const m = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n').exec(src); if (!m) throw new Error('missing ' + name); return m[0]; };

(async () => {
  const PACKS = {
    AU: { taxLedgers: { gst: { output: 'gst_collected', input: 'gst_paid' } } },
    IN: { taxLedgers: { cgst: { output: 'output_cgst', input: 'input_cgst' }, sgst: { output: 'output_sgst', input: 'input_sgst' } } },
    AE: { taxLedgers: { vat: { output: 'output_vat', input: 'input_vat' } } }
  };
  const TAX_ROLE = { AU: 'gst_collected', IN: 'output_cgst', AE: 'output_vat' };
  for (const country of Object.keys(PACKS)) {
    for (const [state, reply] of [['not registered', { tax: { registered: false } }], ['registered', { tax: { registered: true } }], ['unknown', { tax: {} }]]) {
      const box = { Promise, Date, console, api: async () => reply, shopReg: () => PACKS[country] };
      box.window = box;
      vm.createContext(box);
      vm.runInContext(read('app/tax-registration.js'), box);
      vm.runInContext(['obTaxRoles', 'obOffered'].map((n) => take(read('app/cap-opening.js'), n)).join('\n'), box);
      vm.runInContext(take(pageText('accounts.html'), 'taxNavHid'), box);
      const registration = await box.CBTaxReg.read();
      const taxLedger = { code: '2200', role: TAX_ROLE[country] }, bank = { code: '1010', role: 'bank' };
      const offered = (account) => box.obOffered(account, registration);
      const hidden = state === 'not registered';
      check(offered(taxLedger) === !hidden, country + ' ' + state + ': the tax ledger is ' + (hidden ? 'not offered' : 'offered'));
      check(offered(bank) === true, country + ' ' + state + ': the bank ledger is always offered');
      check(box.taxNavHid('overview') === hidden, country + ' ' + state + ': the return menu entry is ' + (hidden ? 'hidden' : 'drawn'));
      check(box.taxNavHid('gstclose') === false, country + ' ' + state + ': the open return view keeps its entry');
    }
  }
  process.exit(failures ? 1 : 0);
})();
