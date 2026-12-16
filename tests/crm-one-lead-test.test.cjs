'use strict';
/* W-45 / W-47 (walk 5 Dec 2026): ONE lead test and ONE count on the CRM screens, and Move in never defaults a contacts file's side silently.
   Source-pinned (red when undone):
   - the record's nav tab and its Customer section go through crmIsLead (cap-crm.js), the same test the Parties and Leads lists use: a lead says "New lead", never "Customer" beside it;
   - the Groups badge counts the rows the Groups list shows, not only the named groups (it said 0 over 4 rows);
   - Move in starts with NO side chosen and greys Read the file with its reason until the person picks (a Xero contacts file carries no customer/supplier flag).
   Run: node tests/crm-one-lead-test.test.cjs */
const assert = require('assert'), fs = require('fs');
const read = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8');
const crm = read('cap-crm.js'), rec = read('cap-crm-record.js'), mi = read('cap-move-in.js') + read('cap-move-in-file.js');
assert(/crmNav\(crmIsLead\(party\) \? 'leads' : 'parties'\)/.test(rec), 'the record tab is read off crmIsLead');
assert(/if \(customerSide && !crmIsLead\(record\)\) secs\.push\(crmCustomerSec\(/.test(rec) && /function crmCustomerSec\(/.test(crm), 'the Customer section is not drawn for a live lead');
assert(!/crmNav\(p\.lead \?/.test(rec), 'no second lead test on the record');
assert(/GROUPS\.rows\.length \+/.test(crm) && !/item\.kind === 'group';\s*\}\)\.length/.test(crm), 'the Groups badge counts every listed row');
assert(/kind: 'accounts', side: ''/.test(mi), 'Move in starts with no side chosen');
assert(/miNeedsSide\(form\.kind\) && !form\.side\) return tx\('Pick which list this file is for'\)/.test(mi), 'Read the file is greyed with its reason until a side is picked');
/* ONE lead test: the api's is_lead. crmIsLead only reads it; no CRM screen compares lead.stage to 'customer' to decide lead-ness (the api rule also counts open money and the supplier role) */
assert(/function crmIsLead\(p\) \{\s*return !!\(p && p\.is_lead\);\s*\}/.test(crm), 'crmIsLead reads is_lead and nothing else');
const strays = [];
for (const f of fs.readdirSync(__dirname + '/../public/app').filter((x) => /^cap-crm.*\.js$/.test(x)))
  read(f).split('\n').forEach((line, i) => { if (/lead\.stage\s*[!=]==\s*'customer'/.test(line)) strays.push(f + ':' + (i + 1)); });
assert.deepStrictEqual(strays, [], 'a second lead test: ' + strays.join(' | '));
console.log('  ok  W-45/W-47: 8 checks');
