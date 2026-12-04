'use strict';
/* BW-04 (boundary walk 4 Dec 2026): the CRM paints a party with ONE name rule, the one the books screens use (the API's `name`: the shop's own name, else the registered name).
   Source-pinned: the party cell, the record header and the Groups window go through crmNameOf; the terms editors say "applies to new bills" (BW-03).
   Run: node tests/crm-one-name.test.cjs */
const assert = require('assert'), fs = require('fs');
const read = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8');
const crm = read('cap-crm.js'), rec = read('cap-crm-record.js'), win = read('cap-crm-groups-window.js');
assert(/function crmNameOf\(p\) \{\s*return \(p && \(p\.name \|\| p\.display_name\)\) \|\| '';/.test(crm), 'one name reader: name first, then display_name');
assert(/esc\(crmNameOf\(p\)\) \+\s*'<\/span>'/.test(crm), 'the Parties cell paints it');
assert(/<h1 data-testid="crm-rec-name">' \+\s*esc\(crmNameOf\(p\)\)/.test(rec), 'the record header paints it');
assert(/esc\(crmNameOf\(item\)\)/.test(win) && /esc\(crmNameOf\(party\)\)/.test(win), 'the Groups window paints it');
assert(!/esc\(p\.display_name\)/.test(crm.replace(/function crmNameOf[\s\S]*?\n\}/, '')), 'no cell paints display_name by itself');
assert(/applies to new bills/.test(read('cap-finance-terms.js')) && /applies to new bills/.test(read('cap-books-party.js')), 'the credit-days fields say it applies to new bills');
console.log('  ok  BW-04/BW-03: 6 checks');
