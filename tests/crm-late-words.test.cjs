/**
 * tests/crm-late-words.test.cjs - cold walk 2026-11-29 row 3 (the CRM Dues column vs the books).
 * Q3: a party whose open bills have no terms says "no terms set", never "late since" (the server sends dues.no_terms; dues.overdue stays false).
 * The painters are cut out of the page's own file (no second copy of the wording). Red before the fix, green after. Run: node tests/crm-late-words.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const { CB_SAID } = require('./said-kit.cjs');
const src = app('cap-crm.js') + '\n' + app('cap-crm-dues.js'); /* the party money lives in cap-crm-dues.js */
const NL = String.fromCharCode(10);
const fn = (name) => {
  const i = src.indexOf('function ' + name + '('); assert(i >= 0, name + ' not found');
  const first = src.slice(i, src.indexOf(NL, i));
  return first.split('{').length === first.split('}').length ? first : src.slice(i, src.indexOf(NL + '}' + NL, i) + 2);
};
globalThis.tx = (s) => s; globalThis.esc = (s) => String(s);
globalThis.bkMoney = (m, c) => (c === 'AUD' ? 'A$' : c + ' ') + (m / 100).toFixed(2);
globalThis.bkDate = (d) => d;
globalThis.CRM = { ledger: true, currency: 'AUD' }; globalThis.crmRolesList = (r) => r; globalThis.crmRealEmail = (e) => e;
eval(['crmMoneyWord', 'crmNothingDueCell', 'crmDueLate', 'crmOldestDay', 'crmOldestSaid', 'crmIsLate', 'crmHasNoTerms', 'crmDueFacts', 'crmDisputedSaid', 'crmLateUsSaid', 'crmDueHiddenCell', 'crmDueCell', 'crmDuesFrom', 'crmDuesFactsFrom', 'crmPartyFrom'].map(fn).join('\n') + '\nglobalThis.due = crmDueCell; globalThis.from = crmPartyFrom;');
const P = (o) => Object.assign({ party_id: 'p1', balance_minor: 0, customer: {}, txn_count: 3 }, o);

let h = due(P({ balance_minor: -5000, no_terms: true, dues_overdue: false, oldest_due: null }));
assert(/no terms set/.test(h) && !/late/.test(h), 'no terms: "no terms set", never late (' + h + ')');
assert(/overdue since 2026-07-08/.test(due(P({ balance_minor: 5000, dues_overdue: true, oldest_due: '2026-07-08' }))), 'a real due date past still says late since');
assert(from({ party_id: 'p1', dues: { balance_minor: 5, customer_oldest_due: null, customer_no_terms: true }, customer: {} }).no_terms === true, 'the API row maps dues.customer_no_terms once');
console.log('crm-late-words: all ok');
