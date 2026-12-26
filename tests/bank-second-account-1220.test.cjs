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
const book = { acct: '1500', accts: [{ code: '1500', role: 'bank', parent_code: '1400' }, { code: '1510', role: 'cash', parent_code: '1300' }, { code: '1540', role: null, parent_code: '1400' }, { code: '1560', role: null, parent_code: '1600' }] }; /* 1540 = a bank ledger the owner added (role null, in the bank group); 1560 = a ledger in no cash or bank group */
const bodies = [];
const calls = [], said = [];
const cx = vm.createContext({ BKSH: { taxRegistered: true, inputCredit: true } /* FIN-208: card takings wait unless the registration was read */, bkshBook: () => book, CBBankPost: POST, toast: (words) => { said.push(words); }, refusalFacts: (err, body) => { said.code = body.code; return err; }, window: undefined });
vm.runInContext(app('bank-words.js'), cx);
const bankSrc = app('cap-bank.js'), constLine = (name) => bankSrc.split('\n').find((l) => l.startsWith('const ' + name + ' = ')) + '\n';
vm.runInContext(constLine('bkbIsBank') + constLine('bkbRoleOf') + fn(bankSrc, 'bkbPaymentEnd') + fn(bankSrc, 'bkbModeOf') + fn(app('cap-bank-sheet.js'), 'bkshModeOf') + app('cap-bank-settle.js'), cx);
const api = async (key, opts) => { calls.push(key); bodies.push(opts && opts.body); return { entry_no: 'E-1', posted: { entry_no: 'E-1' }, payment: {}, duplicate: false }; };
const sendChit = async () => { calls.push('sendChit'); return { duplicate: false }; };
const guard = vm.runInContext('bkshGuardPost', cx), modeOf = vm.runInContext('bkshModeOf', cx);
const settleOf = () => cx.bkbModeOf(book.accts, book.acct, 'payment');
const post = guard(POST.adapter({ api, who: { role: 'owner' }, modeOf, settleOf, sendChit, statementCode: () => book.acct }));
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
    book.acct = '1540'; calls.length = 0; bodies.length = 0;
    if (name === 'payment_in' || name === 'payment_out') {
      const paid = await post(itemOf(name, KINDS[name]));
      ok(paid.ok === true && calls.length === 1 && bodies[0].account === '1540' && bodies[0].mode === 'bank' && bodies[0].direction === (name === 'payment_in' ? 'in' : 'out'), name + ': on the bank ledger the owner added it posts through POST /payments naming ITS OWN ledger (account 1540, mode bank), never the role-bank ledger');
      book.acct = '1560'; calls.length = 0;
      const refusedPay = await post(itemOf(name, KINDS[name]));
      ok(refusedPay.ok === false && refusedPay.code === 'BANK_ACCOUNT_NO_ROLE' && calls.length === 0, name + ': on a ledger in no cash or bank group it is still refused in words with its code');
      book.acct = '1500'; calls.length = 0; bodies.length = 0;
      const main = await post(itemOf(name, KINDS[name]));
      ok(main.ok === true && calls.length === 1 && bodies[0].account === undefined && bodies[0].mode === 'bank', name + ': on the role-bank account it sends the mode alone (no account), as before');
      continue;
    }
    if (name === 'expense' || name === 'income' || name === 'sale') { /* FW4-02: a cost, other income and card takings go on the ledger the owner added, named by its CODE (the api's endOf and the engine's end_ check it) */
      const onB = await post(itemOf(name, KINDS[name]));
      ok(onB.ok === true && calls.length === 1 && (name === 'sale' || bodies[0].paid_from === '1540' || bodies[0].into === '1540') && (name !== 'sale' || bodies[0].into === undefined || bodies[0].into === '1540'), name + ': on the bank ledger the owner added it posts, naming 1540 and never the main bank (' + JSON.stringify(bodies[0]).slice(0, 120) + ')');
      book.acct = '1560'; calls.length = 0;
      const noGroup = await post(itemOf(name, KINDS[name]));
      ok(noGroup.ok === false && noGroup.code === 'BANK_ACCOUNT_NO_ROLE' && calls.length === 0, name + ': on a ledger in no cash or bank group it is still refused in words with its code');
      book.acct = '1500'; calls.length = 0;
      const mainBank = await post(itemOf(name, KINDS[name]));
      ok(mainBank.ok === true && calls.length === 1, name + ': on the role-bank account it still posts');
      continue;
    }
    const refused = await post(itemOf(name, KINDS[name]));
    ok(refused.ok === false && refused.code === 'BANK_ACCOUNT_NO_ROLE' && /no cash or bank role/.test(refused.why) && calls.length === 0, name + ': on the account with no role it is refused in words with its code and no door is called');
    book.acct = '1500'; calls.length = 0;
    const added = await post(itemOf(name, KINDS[name]));
    ok(added.ok === true && calls.length === 1, name + ': on the role-bank account it still posts (' + calls[0] + ')');
  }
  book.acct = '1540'; calls.length = 0;
  /* FIN-128 (25 Dec): a cost to a listed supplier is a cost like any other: it names the statement's own ledger by code (api books-bank-tax bankExpenseSupplier; proven by the api's bank-second-account.realstack step 8) */
  const SUPPLIER = Object.assign({}, PARTY, { name: 'Bright', kind: 'supplier' });
  const supplierCost = (party) => ({ event: Object.assign({ type: 'expense', class: 'rent', paid_from: 'bank', amount: 10 }, base), line, party });
  bodies.length = 0;
  const onSecond = await post(itemOf('supplier_cost', supplierCost(SUPPLIER)));
  ok(onSecond.ok === true && calls.length === 1 && bodies[0].kind === 'bank_expense_supplier' && bodies[0].paid_from === '1540' && bodies[0].supplier === SUPPLIER.id, 'a supplier expense of the bank ledger the owner added posts, on that ledger by its code');
  calls.length = 0;
  const forCustomer = await post(itemOf('customer_cost', supplierCost(PARTY)));
  ok(forCustomer.ok === false && forCustomer.code === 'BANK_ACCOUNT_NO_ROLE' && calls.length === 0, 'a cost naming a customer stays refused');
  book.acct = '1560';
  const noGroupSupplier = await post(itemOf('supplier_cost', supplierCost(SUPPLIER)));
  ok(noGroupSupplier.ok === false && noGroupSupplier.code === 'BANK_ACCOUNT_NO_ROLE' && calls.length === 0, 'and on a ledger in no cash or bank group it is still refused');
  book.acct = '1540';
  ok(cx.bkbModeOf(book.accts, '1540') === null && cx.bkbModeOf(book.accts, '1540', 'payment').account === '1540' && cx.bkbModeOf(book.accts, '1500', 'payment').account === undefined && cx.bkbModeOf(book.accts, '1510', 'payment').mode === 'cash' && cx.bkbModeOf(book.accts, '9999', 'payment') === null, 'bkbModeOf: the plain answer is unchanged; as payment it names a roleless bank ledger by its code, a role ledger by its mode, an unlisted one not at all');
  calls.length = 0;
  ok((await post(itemOf('transfer', transfer))).ok === true && calls.length === 1, 'a transfer on the account with no role still posts');
  ok(post.batchable(itemOf('tax_payment', KINDS.tax_payment)) === false, 'the batch door skips an entry kind still refused for the account with no role, so it is refused one by one');
  book.acct = '1500';
  ok(post.batchable(itemOf('expense', KINDS.expense)) === true, 'the batch door still takes a plain entry of the role-bank account');
  book.acct = '1540';
  ok(post.batchable(itemOf('expense', KINDS.expense)) === true, 'FW4-02: the batch door takes a cost of the bank ledger the owner added (its body names 1540)');
  book.acct = '1500';
  said.length = 0; vm.runInContext('bkbNoRoleToast()', cx);
  ok(said.code === 'BANK_ACCOUNT_NO_ROLE' && /no cash or bank role/.test(said[0]), 'the pay sheet press says it in a toast that carries the code');
  book.acct = '9999';
  ok((await post(itemOf('expense', KINDS.expense))).ok === true, 'an account the chart does not list is left as before (not refused by a guess)');
  console.log(ran + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
