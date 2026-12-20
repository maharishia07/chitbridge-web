'use strict';
/* tests/bank-second-account-1220.test.cjs — BANK-SECOND-ACCOUNT-1 slice 1 (20 Dec 2026), the stop-gap in both directions, per kind.
 * OWNS      the proof that a line of an account with no cash or bank role is refused before any door is called (expense, income, tax payment, drawings, card takings as sales, a payment in and out, a loan instalment, a customer sale),
 *           that a transfer still goes through, and that the SAME kinds still post on the role-bank account (so the refusal is the gate, not a broken fixture)
 * CALLED BY .github/workflows/ci.yml (web check job)
 * FLOW      the real cap-bank.js bkbModeOf + cap-bank-settle.js + cap-bank-sheet.js bkshModeOf + bank-words.js + cap-bank-post.js adapter, a stand-in api that records every door called
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
function fn(text, name) {
  const i = text.indexOf('function ' + name + '('); assert(i >= 0, name + ' is in the source');
  let d = 0; const j = text.indexOf('{', i);
  for (let k = j; k < text.length; k++) { if (text[k] === '{') d++; else if (text[k] === '}' && --d === 0) return text.slice(i, k + 1); }
  throw new Error('unbalanced ' + name);
}
const POST = require('../public/app/cap-bank-post.js');
const book = { acct: '1500', accts: [{ code: '1500', role: 'bank' }, { code: '1510', role: 'cash' }, { code: '1540', role: null }] };
const calls = [], said = [];
const cx = vm.createContext({ bkshBook: () => book, CBBankPost: POST, toast: (words) => { said.push(words); }, refusalFacts: (err, body) => { said.code = body.code; return err; }, window: undefined });
vm.runInContext(app('bank-words.js'), cx);
vm.runInContext(fn(app('cap-bank.js'), 'bkbModeOf') + fn(app('cap-bank-sheet.js'), 'bkshModeOf') + app('cap-bank-settle.js'), cx);
const api = async (key) => { calls.push(key); return { entry_no: 'E-1', posted: { entry_no: 'E-1' }, payment: {}, duplicate: false }; };
const sendChit = async () => { calls.push('sendChit'); return { duplicate: false }; };
const guard = vm.runInContext('bkshGuardPost', cx), modeOf = vm.runInContext('bkshModeOf', cx);
const post = guard(POST.adapter({ api, who: { role: 'owner' }, modeOf, sendChit, statementCode: () => book.acct }));
const PARTY = { status: 'existing', id: '11111111-1111-4111-8111-111111111111', name: 'Pat', kind: 'customer' };
const base = { date: '2026-12-01', narration: 'second account line' };
const line = { date: base.date, narration: base.narration, debit_minor: 1000, credit_minor: 0 }, lineIn = { date: base.date, narration: base.narration, debit_minor: 0, credit_minor: 1000 };
const KINDS = {
  expense: { event: Object.assign({ type: 'expense', class: 'rent', paid_from: 'bank', amount: 10 }, base), line },
  income: { event: Object.assign({ type: 'other_income', class: 'interest', into: 'bank', amount: 10 }, base), line: lineIn },
  tax_payment: { event: Object.assign({ type: 'tax_payment', amount: 10 }, base), line },
  drawings: { event: Object.assign({ type: 'manual', drawings: true, amount: 10 }, base), line },
  sale: { event: Object.assign({ type: 'walkin_day', by_rate: [{ taxable: 10, rate: 0 }] }, base), line: lineIn },
  payment_in: { event: Object.assign({ type: 'payment_received', amount: 10, party: PARTY.id }, base), line: lineIn, party: PARTY },
  payment_out: { event: Object.assign({ type: 'payment_made', amount: 10, party: PARTY.id }, base), line, party: PARTY },
  loan: { event: Object.assign({ type: 'loan_repaid', amount: 10 }, base), line, loanRef: 'L-1', interestMinor: 100 },
  customer_sale: { event: Object.assign({ type: 'sale_bill', amount: 10 }, base), line: lineIn, party: PARTY }
};
const transfer = { event: Object.assign({ type: 'contra', from: 'bank', to: 'cash', amount: 10 }, base), line };
const itemOf = (name, spec) => Object.assign({ ref: 'bank:t:' + name, currency: 'AUD', tax: null }, spec);
let ran = 0; const ok = (c, m) => { assert(c, m); ran++; console.log('  ok  ' + m); };
(async () => {
  for (const name of Object.keys(KINDS)) {
    book.acct = '1540'; calls.length = 0;
    const refused = await post(itemOf(name, KINDS[name]));
    ok(refused.ok === false && refused.code === 'BANK_ACCOUNT_NO_ROLE' && /no cash or bank role/.test(refused.why) && calls.length === 0, name + ': on the account with no role it is refused in words with its code and no door is called');
    book.acct = '1500'; calls.length = 0;
    const added = await post(itemOf(name, KINDS[name]));
    ok(added.ok === true && calls.length === 1, name + ': on the role-bank account it still posts (' + calls[0] + ')');
  }
  book.acct = '1540'; calls.length = 0;
  ok((await post(itemOf('transfer', transfer))).ok === true && calls.length === 1, 'a transfer on the account with no role still posts');
  ok(post.batchable(itemOf('expense', KINDS.expense)) === false, 'the batch door skips a plain entry of the account with no role, so it is refused one by one');
  book.acct = '1500';
  ok(post.batchable(itemOf('expense', KINDS.expense)) === true, 'the batch door still takes a plain entry of the role-bank account');
  said.length = 0; vm.runInContext('bkbNoRoleToast()', cx);
  ok(said.code === 'BANK_ACCOUNT_NO_ROLE' && /no cash or bank role/.test(said[0]), 'the pay sheet press says it in a toast that carries the code');
  book.acct = '9999';
  ok((await post(itemOf('expense', KINDS.expense))).ok === true, 'an account the chart does not list is left as before (not refused by a guess)');
  console.log(ran + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
