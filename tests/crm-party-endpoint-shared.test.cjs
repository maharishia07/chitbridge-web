/**
 * tests/crm-party-endpoint-shared.test.cjs - CRM-PARTY-ENDPOINT-1: the Accounts page's add-party said "no endpoint crmParty" because the row lived only in cap-crm.js, which accounts.html does not load.
 * The row is in CB_PARTY_EP (accounts-shell.js, shared), declared once, and every api('name') of cap-crm-add.js (an accounts.html script) is declared there.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const shell = app('accounts-shell.js'), crm = app('cap-crm.js'), add = app('cap-crm-add.js');
assert(/CB_PARTY_EP = \{[\s\S]*?\n\s+crmParty: \{/.test(shell), 'crmParty is a CB_PARTY_EP row (accounts-shell.js)');
assert(!/\n\s+crmParty: \{/.test(crm), 'crmParty is not declared again in cap-crm.js');
const used = [...add.matchAll(/\bapi\('(\w+)'/g)].map((m) => m[1]);
assert(used.includes('crmParty'), 'cap-crm-add.js still reads crmParty');
used.forEach((n) => assert(new RegExp('\\n\\s+' + n + ': \\{').test(shell), "cap-crm-add.js reads api('" + n + "') but accounts-shell.js has no row"));
console.log('crm-party-endpoint-shared: all ok');
