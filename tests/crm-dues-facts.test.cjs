/**
 * tests/crm-dues-facts.test.cjs - DISP-G1 / CRM P1-1b web half (api #2007): the party row's dues carries customer_disputed_minor,
 * supplier_oldest_due, supplier_no_terms, supplier_overdue; the Dues cell paints them (list and record share crmDueCell).
 * Null or absent (an older api, or a cost-blind reader: R2 hides the money key, the date and the late word stay) paints NOTHING, never 0.
 * Painters cut from the page's own files. Fails without the painting. Runs in CI (ci.yml, the unit list).
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const { CB_SAID } = require('./said-kit.cjs');
const src = app('cap-crm.js') + '\n' + app('cap-crm-dues.js');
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
const row = (dues) => from({ party_id: 'p1', dues: Object.assign({ balance_minor: 0, overdue: false }, dues), customer: {}, supplier: {} });

let h = due(row({ balance_minor: 100000, customer_disputed_minor: 25000 }));
assert(/In dispute A\$250\.00/.test(h) && /party-due-disputed-p1/.test(h), 'a disputed part is said through the money formatter: ' + h);
for (const k of [null, undefined, 0]) assert(!/dispute A\$/i.test(due(row({ balance_minor: 100000, customer_disputed_minor: k }))), 'disputed ' + k + ' paints nothing (never 0)');
h = due(row({ balance_minor: -5000, supplier_overdue: true, supplier_oldest_due: '2026-09-01' }));
assert(/overdue since 2026-09-01/.test(h) && /oldest due 2026-09-01/.test(h), 'a supplier we owe says late since its own oldest due day: ' + h);
h = due(row({ balance_minor: -5000, supplier_overdue: true, supplier_oldest_due: null }));
assert(/overdue/.test(h) && !/overdue since/.test(h), 'late with no date says only late: ' + h);
assert(/no terms set/.test(due(row({ balance_minor: -5000, supplier_no_terms: true }))), 'a supplier with no terms says so');
assert(!/late|overdue|no terms/.test(due(row({ balance_minor: -5000, supplier_overdue: false, supplier_no_terms: false }))), 'nothing late, nothing said');
h = due(row({ balance_minor: 5000, supplier_overdue: true, overdue: false }));
assert(/You are late paying/.test(h), 'owed to us but late paying our supplier half says so: ' + h);
h = due(row({ balance_minor: null, cost_hidden: true }));
assert(/hidden/.test(h) && !/dispute|late|overdue/i.test(h), 'a cost-blind row says hidden and nothing else: ' + h);
h = due(row({ balance_minor: -5000, supplier_overdue: true, supplier_oldest_due: '2026-09-01', customer_disputed_minor: null }));
assert(!/dispute A\$/i.test(h) && /overdue since/.test(h), 'the date and late word stay when the money key is hidden: ' + h);
assert(/overdue since/.test(due(row({ balance_minor: 5000, overdue: true, customer_oldest_due: '2026-08-08' }))), 'the customer side is unchanged');
console.log('crm-dues-facts: all ok');
