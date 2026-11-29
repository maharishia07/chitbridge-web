/**
 * tests/crm-late-writeoff-words.test.cjs - cold walk 2026-11-29 rows 3 and 4 (the CRM Dues column vs the books).
 * Q3: a party whose open bills have no terms says "no terms set", never "late since" (the server sends dues.no_terms; dues.overdue stays false).
 * Q4: a party the books wrote off (dues.written_off_minor, shop currency) says "Settled · A$594.00 written off", never a bare "Settled" (which says paid).
 * The painters are cut out of the page's own file (no second copy of the wording). Red before the fix, green after. Run: node tests/crm-late-writeoff-words.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-crm.js'), 'utf8').replace(/\r\n/g, '\n');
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
eval(['crmNothingDueCell', 'crmDueCell', 'crmPartyFrom'].map(fn).join('\n') + '\nglobalThis.due = crmDueCell; globalThis.from = crmPartyFrom;');
const P = (o) => Object.assign({ party_id: 'p1', balance_minor: 0, customer: {}, txn_count: 3 }, o);

let h = due(P({ balance_minor: -5000, no_terms: true, dues_overdue: false, oldest_due: null }));
assert(/no terms set/.test(h) && !/late/.test(h), 'no terms: "no terms set", never late (' + h + ')');
assert(/late since 2026-07-08/.test(due(P({ balance_minor: 5000, dues_overdue: true, oldest_due: '2026-07-08' }))), 'a real due date past still says late since');
h = due(P({ written_off_minor: 59400 }));
assert(/Settled \u00b7 A\$594\.00 written off/.test(h) && /shop's currency/.test(h), 'written off A$594.00 is said beside Settled, with the currency note (' + h + ')');
assert(/>Settled</.test(due(P({}))), 'nothing written off: plain Settled');
assert(!/written off/.test(due(P({ customer: {}, txn_count: 0, written_off_minor: 100 }))), 'a party with no bill is "Nothing yet", not written off');
const q = from({ party_id: 'p1', dues: { balance_minor: 0, oldest_due: null, no_terms: true, written_off_minor: 59400 }, customer: {} });
assert(q.no_terms === true && q.written_off_minor === 59400, 'the API row maps no_terms and written_off_minor once');
console.log('crm-late-writeoff-words: all ok');
