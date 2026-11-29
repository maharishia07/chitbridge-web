'use strict';
/* cold walk 29 Nov #5: the Parties row says "Possible duplicate" when the server sends possible_duplicates, and nothing when it sends none.
   public/app/cap-crm.js crmTwinChip run in node. Run: node tests/crm-twin-chip.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../public/app/cap-crm.js', 'utf8');
const at = src.indexOf('function crmTwinChip'); assert(at > 0, 'crmTwinChip exists');
const body = src.slice(at, src.indexOf('/**', at));
const cx = vm.createContext({ esc: (s) => String(s), tx: (s) => s }); vm.runInContext(body, cx);
const h = cx.crmTwinChip({ possible_duplicates: [{ name: 'Bean Co Roasters', party_no: 'P-00003', why: 'name' }] });
assert(/Possible duplicate/.test(h) && /crm-twin/.test(h) && /Bean Co Roasters P-00003/.test(h), 'names the twin');
assert.strictEqual(cx.crmTwinChip({ possible_duplicates: [] }), '');
assert.strictEqual(cx.crmTwinChip({}), '');
assert(/Same tax ID/.test(cx.crmTwinChip({ possible_duplicates: [{ name: 'X', why: 'tax_id' }] })));
assert(/crmTwinChip\(p\)/.test(src.slice(src.indexOf('function crmPartyCell'), src.indexOf('function crmRoleKey'))), 'the party cell shows it');
console.log('  ok  crm-twin-chip: 5 checks');
