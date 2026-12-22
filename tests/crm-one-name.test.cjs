'use strict';
/* BW-04 (boundary walk 4 Dec 2026): the CRM paints a party with ONE name rule, the one the books screens use (the API's `name`: the shop's own name, else the registered name).
   Source-pinned: the party cell, the record header and the Groups window go through partyNameOf; the terms editors say "applies to new bills" (BW-03).
   Run: node tests/crm-one-name.test.cjs */
const assert = require('assert'), fs = require('fs');
const read = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8');
const crm = read('cap-crm.js'), rec = read('cap-crm-record.js'), win = read('cap-crm-groups-window.js');
const helpers = read('helpers.js');
assert(/function partyNameOf\(party, opt\) \{ return party \? \(\(opt && opt\.for === 'document' \? \[party\.name, party\.display_name, party\.nickname\] : \[party\.name, party\.nickname, party\.display_name\]\)\.find\(Boolean\) \|\| ''\) : ''; \}/.test(helpers), 'one name reader (helpers.js): screen form and document form');
assert(/esc\(partyNameOf\(p\)\) \+\s*'<\/span>'/.test(crm), 'the Parties cell paints it');
assert(/<h1 data-testid="crm-rec-name">' \+\s*esc\(partyNameOf\(party\)\)/.test(rec), 'the record header paints it');
assert(/esc\(partyNameOf\(item\)\)/.test(win) && /esc\(partyNameOf\(party\)\)/.test(win), 'the Groups window paints it');
assert(!/esc\(p\.display_name\)/.test(crm.replace(/function partyNameOf[\s\S]*?\n\}/, '')), 'no cell paints display_name by itself');
assert(/applies to new \{docs\}/.test(read('cap-finance-terms.js')) && /applies to new \{docs\}/.test(read('cap-books-party.js')), 'the credit-days fields say it applies to new invoices or bills, by side (FW3-03; BW-03)');
console.log('  ok  BW-04/BW-03: 6 checks');
/* the guard: no CRM screen picks a name by itself — a `display_name ||` / `nickname ||` / `.display_name)` paint outside partyNameOf is a second method (BW-04 follow-up) */
const strays = [];
for (const f of ['cap-books-party.js', 'cap-books.js', 'cap-suppliers.js', 'cap-chit2.js', 'cap-crm.js', 'cap-crm-record.js', 'cap-crm-groups-window.js', 'cap-crm-groups-sheet.js', 'cap-crm-leads.js', 'cap-crm-add.js']) {
  read(f).split('\n').forEach((line, i) => { if (!/On the network|'Nickname'/.test(line) && (/\b(display_name|nickname)\s*\|\|/.test(line) || /esc\([^()]*\.display_name\)/.test(line))) strays.push(f + ':' + (i + 1) + ' ' + line.trim().slice(0, 80)); });
}
assert.deepStrictEqual(strays.filter((x) => !/partyNameOf/.test(x)), [], 'a second name reader: ' + strays.join(' | '));
console.log('  ok  BW-04 follow-up: no second name reader in the CRM screens');
